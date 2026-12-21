import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import {
  extractRevealUrlFromEmail,
  getPrimaryRecipientAddress,
  listMailpitMessages,
  waitForMailpitMessages,
} from "./mailpit";

interface ParticipantFixture {
  readonly name: string;
  readonly email: string;
  readonly giftHint: string;
}

const EVIDENCE_DIR = process.env.E2E_EVIDENCE_DIR?.trim() || "";

interface ErrorTracker {
  readonly errors: ReadonlyArray<string>;
  readonly attach: (page: Page, label: string) => void;
  readonly expectNetworkErrorOnce: (pattern: RegExp) => void;
}

function createErrorTracker(): ErrorTracker {
  const errors: Array<string> = [];
  const expectedOnce: Array<RegExp> = [];

  const record = (entry: string, rawConsoleText?: string): void => {
    if (rawConsoleText !== undefined) {
      const matchIdx = expectedOnce.findIndex((regex) => regex.test(rawConsoleText));
      if (matchIdx !== -1) {
        expectedOnce.splice(matchIdx, 1);
        return;
      }
    }
    errors.push(entry);
  };

  return {
    errors,
    expectNetworkErrorOnce(pattern: RegExp) {
      expectedOnce.push(pattern);
    },
    attach(page: Page, label: string) {
      page.on("pageerror", (error) => {
        record(`[${label} pageerror] ${error.message}`);
      });
      page.on("console", (message) => {
        if (message.type() === "error") {
          const text = message.text();
          record(`[${label} console.error] ${text}`, text);
        }
      });
    },
  };
}

function trackPageErrors(page: Page, label: string, tracker: ErrorTracker): void {
  tracker.attach(page, label);
}

async function captureEvidence(page: Page, filename: string): Promise<void> {
  if (!EVIDENCE_DIR) {
    return;
  }
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  await page.screenshot({
    path: path.join(EVIDENCE_DIR, filename),
    fullPage: true,
  });
}

async function assertNoHorizontalOverflow(page: Page, contextLabel: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${contextLabel} has horizontal overflow (${metrics.scrollWidth}px > ${metrics.clientWidth}px)`,
  ).toBeLessThanOrEqual(metrics.clientWidth + 1);
}

async function selectThemeMode(
  page: Page,
  modeLabel: "Snowy Morning" | "Christmas Eve Hearth",
): Promise<void> {
  await page.getByRole("button", { name: "Theme settings" }).click();
  await page.getByRole("menuitemradio", { name: modeLabel }).click();
  if (modeLabel === "Christmas Eve Hearth") {
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  } else {
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  }
}

async function addDraftParticipant(page: Page, participant: ParticipantFixture): Promise<void> {
  const form = page.getByTestId("add-participant-form");
  await form.getByLabel("Participant Name").fill(participant.name);
  await form.getByLabel("Email Address").fill(participant.email);
  await form.getByLabel("Gift Hint (optional)").fill(participant.giftHint);
  await form.getByRole("button", { name: "Add Participant" }).click();
  await expect(page.getByRole("list", { name: "Participant roster" })).toContainText(
    participant.name,
  );
  await expect(page.getByRole("list", { name: "Participant roster" })).toContainText(
    participant.email,
  );
}

test.describe("Family Secret Santa end-to-end journey", () => {
  test("full organizer lifecycle, Mailpit delivery, two-step reveal + live SSE, Spoiler Shield, lock/unlock, and Cycle Splice", async ({
    browser,
    baseURL,
  }) => {
    const origin = (baseURL ?? "http://localhost:3000").replace(/\/+$/, "");
    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const listName = `North Pole Family ${runId}`;
    const passphrase = `holly-jolly-${runId}`;
    const errorTracker = createErrorTracker();

    const initialParticipants: ReadonlyArray<ParticipantFixture> = [
      {
        name: "Clara Noel",
        email: `clara+${runId}@northpole.test`,
        giftHint: "Cozy wool socks and peppermint cocoa",
      },
      {
        name: "Bruno Pine",
        email: `bruno+${runId}@northpole.test`,
        giftHint: "Pour-over coffee beans and jazz vinyl",
      },
      {
        name: "Sofia Frost",
        email: `sofia+${runId}@northpole.test`,
        giftHint: "Hand-painted ceramic mug and mystery novel",
      },
    ];
    const newcomer: ParticipantFixture = {
      name: "Lucas Star",
      email: `lucas+${runId}@northpole.test`,
      giftHint: "Maple shortbread cookies and board games",
    };
    const allParticipantsByName = new Map<string, ParticipantFixture>(
      [...initialParticipants, newcomer].map((p) => [p.name, p]),
    );
    const allRunEmails = [...initialParticipants, newcomer].map((p) => p.email.toLowerCase());

    const organizerContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const organizerPage = await organizerContext.newPage();
    trackPageErrors(organizerPage, "organizer", errorTracker);

    try {
      // 1. Organizer creates a Secret Santa List with a List Passphrase on `/`
      await organizerPage.goto("/");
      await expect(
        organizerPage.getByRole("heading", {
          name: "Cozy Family Secret Santa, Without Spoiling the Surprise",
        }),
      ).toBeVisible();
      await assertNoHorizontalOverflow(organizerPage, "landing desktop");
      await captureEvidence(organizerPage, "01-landing-desktop-light.png");

      await organizerPage.getByLabel("List Name").fill(listName);
      await organizerPage.getByLabel("Exchange Date (optional)").fill("2026-12-24");
      await organizerPage.getByLabel("Budget (optional)").fill("$40 per gift");
      await organizerPage
        .getByLabel("Holiday Message (optional)")
        .fill("Bring your wrapped gift before Christmas Eve dinner!");
      await organizerPage.getByLabel("List Passphrase", { exact: true }).fill(passphrase);
      await organizerPage.getByRole("button", { name: "Create Secret Santa List" }).click();

      // Lands unlocked on `/lists/:id` with one-time "Copy Manage Link" prompt
      await organizerPage.waitForURL(/\/lists\/[0-9a-f-]+/i);
      const managePath = new URL(organizerPage.url()).pathname;
      const listId = managePath.split("/").filter(Boolean).at(-1);
      expect(listId).toBeTruthy();

      await expect(organizerPage.getByRole("heading", { name: listName })).toBeVisible();
      const manageBanner = organizerPage.getByTestId("manage-link-banner");
      await expect(manageBanner).toBeVisible();
      await expect(manageBanner).toContainText("Bookmark Your Private Manage Link");
      await manageBanner.getByRole("button", { name: "Copy Manage Link" }).click();
      await expect(manageBanner.getByRole("button", { name: "Manage Link Copied" })).toBeVisible();

      // Verify SSE live badge connects on the organizer workspace
      await expect(organizerPage.getByTestId("live-status-pill")).toContainText("Live");

      // Add 3 Participants (with giftHint)
      for (const participant of initialParticipants) {
        await addDraftParticipant(organizerPage, participant);
      }

      // Trigger Draw & Send Emails
      const drawButton = organizerPage.getByRole("button", { name: "Draw & Send Emails" });
      await expect(drawButton).toBeEnabled();
      await drawButton.click();

      const drawDialog = organizerPage.getByRole("alertdialog");
      await expect(drawDialog).toContainText("Draw Secret Santa & Send Emails?");
      await drawDialog.getByRole("button", { name: "Confirm Draw & Send" }).click();

      await expect(organizerPage.getByTestId("drawn-assignments-section")).toBeVisible();
      await expect(organizerPage.getByTestId("delivery-summary-strip")).toContainText("3 / 3");
      await expect(organizerPage.getByTestId("delivery-summary-strip")).toContainText("0 / 3");
      await captureEvidence(organizerPage, "02-organizer-drawn-shielded.png");

      // 2. Query Mailpit HTTP API to assert 3 festive HTML emails arrived with valid `/reveal/:token` links
      const initialEmails = await waitForMailpitMessages({
        recipientEmails: initialParticipants.map((p) => p.email),
        expectedCount: 3,
      });
      expect(initialEmails).toHaveLength(3);

      const initialEmailIdSet = new Set(initialEmails.map((m) => m.ID));
      const revealUrlByEmail = new Map<string, string>();
      const participantByEmail = new Map(
        initialParticipants.map((p) => [p.email.toLowerCase(), p]),
      );

      for (const emailMessage of initialEmails) {
        const toAddress = getPrimaryRecipientAddress(emailMessage);
        const giver = participantByEmail.get(toAddress);
        expect(giver, `Unexpected email recipient: ${toAddress}`).toBeDefined();
        expect(emailMessage.Subject).toBe(`Unwrap your Secret Santa Assignment for ${listName}`);
        expect(emailMessage.HTML).toContain(listName);
        expect(emailMessage.HTML).toContain(giver!.name);
        expect(emailMessage.HTML).toContain("Unwrap Your Secret Santa Gift");

        const revealUrl = extractRevealUrlFromEmail(emailMessage, origin);
        revealUrlByEmail.set(toAddress, revealUrl);

        // Anti-spoiler check: email must never leak any other participant's name
        for (const other of initialParticipants) {
          if (other.email.toLowerCase() !== toAddress) {
            expect(emailMessage.HTML).not.toContain(other.name);
            expect(emailMessage.Text).not.toContain(other.name);
          }
        }
      }
      expect(revealUrlByEmail.size).toBe(3);

      // 3. Recipient opens one `/reveal/:token` link in a fresh incognito browser context
      const unwrappingGiver = initialParticipants[0]!;
      const unwrappingRevealUrl = revealUrlByEmail.get(unwrappingGiver.email.toLowerCase())!;
      const recipientContext = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });
      const recipientPage = await recipientContext.newPage();
      trackPageErrors(recipientPage, "recipient", errorTracker);

      try {
        await recipientPage.goto(unwrappingRevealUrl);
        await expect(recipientPage.getByTestId("reveal-stage-card")).toBeVisible();
        await expect(
          recipientPage.getByRole("heading", { name: `Merry Christmas, ${unwrappingGiver.name}!` }),
        ).toBeVisible();
        await expect(recipientPage.getByTestId("reveal-gift-box")).toBeVisible();
        await expect(recipientPage.getByTestId("reveal-recipient-card")).toHaveCount(0);
        await captureEvidence(recipientPage, "03-reveal-sealed.png");

        // Anti-prefetch invariant: GET /reveal/:token must NOT mark participant Revealed
        await expect(organizerPage.getByTestId("delivery-summary-strip")).toContainText("0 / 3");
        const giverRow = organizerPage
          .locator('[data-testid^="drawn-participant-row-"]')
          .filter({ hasText: unwrappingGiver.email });
        await expect(giverRow).toContainText("Unopened");
        await expect(giverRow).not.toContainText("Revealed");

        // Click "Unwrap Your Secret Santa"
        await recipientPage.getByRole("button", { name: "Unwrap Your Secret Santa" }).click();

        await expect(recipientPage.getByTestId("reveal-recipient-card")).toBeVisible();
        const revealedName = (
          await recipientPage.getByTestId("revealed-recipient-name").innerText()
        ).trim();
        expect(revealedName).not.toBe(unwrappingGiver.name);
        const expectedRecipient = allParticipantsByName.get(revealedName);
        expect(expectedRecipient, `Unknown revealed recipient: ${revealedName}`).toBeDefined();
        await expect(recipientPage.getByTestId("revealed-gift-hint")).toContainText(
          expectedRecipient!.giftHint,
        );

        // Wait for unwrap animation to settle to revealed state showing "Replay Animation"
        await expect(
          recipientPage.getByRole("button", { name: "Replay Animation" }),
        ).toBeVisible();
        await captureEvidence(recipientPage, "04-reveal-unwrapped.png");

        // Verify Organizer's `/lists/:id` updates live via SSE to `Revealed` without page reload!
        await expect(giverRow).toContainText("Revealed");
        await expect(organizerPage.getByTestId("delivery-summary-strip")).toContainText("1 / 3");

        // 4. Revisit the same `/reveal/:token` -> immediate revealed card + "Replay Animation"
        await recipientPage.reload();
        await expect(recipientPage.getByTestId("reveal-recipient-card")).toBeVisible();
        await expect(recipientPage.getByTestId("revealed-recipient-name")).toHaveText(revealedName);
        const replayButton = recipientPage.getByRole("button", { name: "Replay Animation" });
        await expect(replayButton).toBeVisible();
        await replayButton.click();
        await expect(replayButton).toBeVisible();
        await expect(recipientPage.getByTestId("revealed-recipient-name")).toHaveText(revealedName);
      } finally {
        await recipientContext.close();
      }

      // 5. Organizer toggles Spoiler Shield (per-row and Reveal All), locks list, verifies gate, unlocks
      await expect(organizerPage.locator('[data-testid^="pairing-masked-"]')).toHaveCount(3);
      await expect(organizerPage.locator('[data-testid^="pairing-revealed-"]')).toHaveCount(0);

      // Per-row toggle
      await organizerPage
        .getByRole("button", { name: `Reveal pairing for ${unwrappingGiver.name}` })
        .click();
      await expect(organizerPage.locator('[data-testid^="pairing-revealed-"]')).toHaveCount(1);
      await expect(organizerPage.locator('[data-testid^="pairing-masked-"]')).toHaveCount(2);
      await organizerPage
        .getByRole("button", { name: `Hide pairing for ${unwrappingGiver.name}` })
        .click();
      await expect(organizerPage.locator('[data-testid^="pairing-revealed-"]')).toHaveCount(0);

      // Reveal All toggle + verify single valid Hamiltonian cycle (no self-draws, 3 distinct recipients)
      const revealAllSwitch = organizerPage.getByRole("switch", { name: "Reveal All Pairings" });
      await revealAllSwitch.click();
      await expect(organizerPage.locator('[data-testid^="pairing-revealed-"]')).toHaveCount(3);
      const revealedPairingTexts = await organizerPage
        .locator('[data-testid^="pairing-revealed-"]')
        .allInnerTexts();
      const assignedRecipients = revealedPairingTexts.map((t) => t.replace(/^Buying for\s+/i, "").trim());
      expect(new Set(assignedRecipients).size).toBe(3);

      // Re-enable Spoiler Shield
      await revealAllSwitch.click();
      await expect(organizerPage.locator('[data-testid^="pairing-masked-"]')).toHaveCount(3);

      // Lock List -> Passphrase Unlock Gate -> reject wrong passphrase -> unlock with valid passphrase
      await organizerPage.getByRole("button", { name: "Lock List" }).click();
      await expect(
        organizerPage.getByRole("heading", { name: "Unlock Secret Santa List" }),
      ).toBeVisible();
      await captureEvidence(organizerPage, "05-passphrase-unlock-gate.png");

      await organizerPage.getByLabel("List Passphrase", { exact: true }).fill("wrong-passphrase-123");
      errorTracker.expectNetworkErrorOnce(
        /Failed to load resource: the server responded with a status of 401/i,
      );
      await organizerPage.getByRole("button", { name: "Unlock List" }).click();
      await expect(
        organizerPage.getByText("Incorrect List Passphrase. Please try again."),
      ).toBeVisible();
      await expect(
        organizerPage.getByRole("heading", { name: "Unlock Secret Santa List" }),
      ).toBeVisible();

      await organizerPage.getByLabel("List Passphrase", { exact: true }).fill(passphrase);
      await organizerPage.getByRole("button", { name: "Unlock List" }).click();
      await expect(organizerPage.getByRole("heading", { name: listName })).toBeVisible();
      await expect(organizerPage.getByTestId("drawn-assignments-section")).toBeVisible();

      // 6. Organizer late-adds a 4th Participant (Cycle Splice)
      await organizerPage.getByRole("button", { name: "Add Late Participant" }).click();
      const spliceForm = organizerPage.getByTestId("add-late-participant-form");
      await expect(spliceForm).toBeVisible();
      await spliceForm.getByLabel("Participant Name").fill(newcomer.name);
      await spliceForm.getByLabel("Email Address").fill(newcomer.email);
      await spliceForm.getByLabel("Gift Hint (optional)").fill(newcomer.giftHint);
      await spliceForm.getByRole("button", { name: "Add & Splice Into Cycle" }).click();

      const feedbackBanner = organizerPage.getByTestId("mutation-feedback-banner");
      await expect(feedbackBanner).toBeVisible();
      const feedbackText = await feedbackBanner.innerText();
      expect(feedbackText).toContain("Cycle Splice complete!");
      expect(feedbackText).toContain(newcomer.name);

      // Identify the single affected giver named in the feedback banner
      const affectedGiver = initialParticipants.find((p) => feedbackText.includes(p.name));
      expect(
        affectedGiver,
        `Cycle Splice banner did not name one of the existing participants: "${feedbackText}"`,
      ).toBeDefined();
      // Unrevealed givers are preferred over the already-revealed giver
      expect(affectedGiver!.name).not.toBe(unwrappingGiver.name);

      await expect(organizerPage.getByTestId("delivery-summary-strip")).toContainText("4 / 4");

      // Query Mailpit: ONLY the newcomer (initial invite) and single affected giver (updated notice) get new emails
      const spliceEmails = await waitForMailpitMessages({
        recipientEmails: allRunEmails,
        excludeMessageIds: initialEmailIdSet,
        expectedCount: 2,
      });

      // Wait briefly to confirm no stray 3rd email is sent to unaffected givers
      await organizerPage.waitForTimeout(1000);
      const allMessagesAfterSplice = (await listMailpitMessages()).filter(
        (m) =>
          !initialEmailIdSet.has(m.ID) &&
          m.To.some((r) => allRunEmails.includes(r.Address.toLowerCase())),
      );
      expect(allMessagesAfterSplice).toHaveLength(2);

      const spliceRecipients = new Set(spliceEmails.map((m) => getPrimaryRecipientAddress(m)));
      expect(spliceRecipients).toEqual(
        new Set([newcomer.email.toLowerCase(), affectedGiver!.email.toLowerCase()]),
      );

      const newcomerEmail = spliceEmails.find(
        (m) => getPrimaryRecipientAddress(m) === newcomer.email.toLowerCase(),
      )!;
      const updatedGiverEmail = spliceEmails.find(
        (m) => getPrimaryRecipientAddress(m) === affectedGiver!.email.toLowerCase(),
      )!;

      expect(newcomerEmail.Subject).toBe(`Unwrap your Secret Santa Assignment for ${listName}`);
      expect(updatedGiverEmail.Subject).toBe(`Updated Secret Santa Assignment for ${listName}`);
      expect(updatedGiverEmail.HTML).toContain("Your Secret Santa Assignment Has Been Updated");

      const newcomerRevealUrl = extractRevealUrlFromEmail(newcomerEmail, origin);
      const affectedGiverNewRevealUrl = extractRevealUrlFromEmail(updatedGiverEmail, origin);
      const affectedGiverOldRevealUrl = revealUrlByEmail.get(affectedGiver!.email.toLowerCase())!;
      expect(affectedGiverNewRevealUrl).not.toBe(affectedGiverOldRevealUrl);
      expect(newcomerRevealUrl).toContain("/reveal/");

      // Open the affected giver's OLD reveal link -> friendly revoked-link screen
      const revokedContext = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });
      const revokedPage = await revokedContext.newPage();
      trackPageErrors(revokedPage, "revoked-reveal", errorTracker);
      try {
        errorTracker.expectNetworkErrorOnce(
          /Failed to load resource: the server responded with a status of 404/i,
        );
        await revokedPage.goto(affectedGiverOldRevealUrl);
        await expect(revokedPage.getByTestId("reveal-not-found")).toBeVisible();
        await expect(
          revokedPage.getByRole("heading", { name: "This Reveal Link Is No Longer Active" }),
        ).toBeVisible();
        await captureEvidence(revokedPage, "06-reveal-revoked-link.png");

        // Also confirm the affected giver's NEW reveal link works and reveals the newcomer
        await revokedPage.goto(affectedGiverNewRevealUrl);
        await expect(revokedPage.getByTestId("reveal-stage-card")).toBeVisible();
        await revokedPage.getByRole("button", { name: "Unwrap Your Secret Santa" }).click();
        await expect(revokedPage.getByTestId("revealed-recipient-name")).toHaveText(newcomer.name);
        await expect(revokedPage.getByTestId("revealed-gift-hint")).toContainText(
          newcomer.giftHint,
        );
      } finally {
        await revokedContext.close();
      }

      // 7. Theme toggle (Snowy Morning light & Christmas Eve Hearth dark) + desktop & mobile viewports
      await selectThemeMode(organizerPage, "Christmas Eve Hearth");
      await captureEvidence(organizerPage, "07-organizer-desktop-dark.png");
      await assertNoHorizontalOverflow(organizerPage, "list detail desktop dark");

      // Mobile viewport (390x844) checks on organizer page, landing page, and reveal page
      await organizerPage.setViewportSize({ width: 390, height: 844 });
      await assertNoHorizontalOverflow(organizerPage, "list detail mobile dark");
      await captureEvidence(organizerPage, "08-organizer-mobile-dark.png");

      // Open mobile nav drawer and navigate to `/`
      await organizerPage.getByRole("button", { name: "Open navigation menu" }).click();
      await expect(organizerPage.getByTestId("mobile-nav-drawer")).toBeVisible();
      await organizerPage
        .getByTestId("mobile-nav-drawer")
        .getByRole("link", { name: "Home" })
        .click();
      await organizerPage.waitForURL(`${origin}/`);
      await selectThemeMode(organizerPage, "Snowy Morning");
      await assertNoHorizontalOverflow(organizerPage, "landing mobile light");
      await captureEvidence(organizerPage, "09-landing-mobile-light.png");

      // Mobile check on reveal screen + theme toggle
      const mobileRevealContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
      });
      const mobileRevealPage = await mobileRevealContext.newPage();
      trackPageErrors(mobileRevealPage, "mobile-reveal", errorTracker);
      try {
        await mobileRevealPage.goto(newcomerRevealUrl);
        await expect(mobileRevealPage.getByTestId("reveal-stage-card")).toBeVisible();
        await assertNoHorizontalOverflow(mobileRevealPage, "reveal mobile light");
        await selectThemeMode(mobileRevealPage, "Christmas Eve Hearth");
        await assertNoHorizontalOverflow(mobileRevealPage, "reveal mobile dark");
        await captureEvidence(mobileRevealPage, "10-reveal-mobile-dark.png");
      } finally {
        await mobileRevealContext.close();
      }

      expect(
        errorTracker.errors,
        `Browser console/page errors detected:\n${errorTracker.errors.join("\n")}`,
      ).toEqual([]);
    } finally {
      await organizerContext.close();
    }
  });
});
