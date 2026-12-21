import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import {
  extractAndVerifyRevealUrl,
  filterMailpitMessages,
  getPrimaryRecipientAddress,
  listMailpitMessages,
  waitForMailpitMessages,
} from "./mailpit";

interface ParticipantFixture {
  readonly name: string;
  readonly email: string;
  readonly giftHint: string;
}

interface ErrorTracker {
  readonly errors: ReadonlyArray<string>;
  readonly unmatchedAllowances: () => ReadonlyArray<string>;
  readonly attach: (page: Page, label: string) => void;
  readonly allowConsoleErrorOnce: (pattern: RegExp) => void;
}

const EVIDENCE_DIR = process.env.E2E_EVIDENCE_DIR?.trim() || "";

function requireDefined<T>(value: T | undefined | null, message: string): T {
  expect(value, message).toBeDefined();
  if (value === undefined || value === null) {
    throw new Error(message);
  }
  return value;
}

function createErrorTracker(): ErrorTracker {
  const errors: Array<string> = [];
  const allowedOnce: Array<RegExp> = [];

  const record = (entry: string, rawConsoleText?: string): void => {
    if (rawConsoleText !== undefined) {
      const matchIdx = allowedOnce.findIndex((regex) => regex.test(rawConsoleText));
      if (matchIdx !== -1) {
        allowedOnce.splice(matchIdx, 1);
        return;
      }
    }
    errors.push(entry);
  };

  return {
    errors,
    unmatchedAllowances: () => allowedOnce.map((regex) => regex.toString()),
    allowConsoleErrorOnce(pattern: RegExp) {
      allowedOnce.push(pattern);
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
  await expect(page.locator("html")).not.toHaveClass(/\btheme-switching\b/);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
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
    errorTracker.attach(organizerPage, "organizer");

    try {
      let managePath = "";

      await test.step("1. Organizer creates list, copies manage link, adds 3 participants, and draws", async () => {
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

        await organizerPage.waitForURL(/\/lists\/[0-9a-f-]+/i);
        managePath = new URL(organizerPage.url()).pathname;
        expect(managePath.split("/").filter(Boolean).at(-1)).toBeTruthy();

        await expect(organizerPage.getByRole("heading", { name: listName })).toBeVisible();
        const manageBanner = organizerPage.getByTestId("manage-link-banner");
        await expect(manageBanner).toBeVisible();
        await expect(manageBanner).toContainText("Bookmark Your Private Manage Link");
        await manageBanner.getByRole("button", { name: "Copy Manage Link" }).click();
        await expect(
          manageBanner.getByRole("button", { name: "Manage Link Copied" }),
        ).toBeVisible();
        const copiedManageUrl = await organizerPage.evaluate(() => navigator.clipboard.readText());
        expect(copiedManageUrl).toBe(`${origin}${managePath}`);

        await expect(organizerPage.getByTestId("live-status-pill")).toContainText("Live");

        for (const participant of initialParticipants) {
          await addDraftParticipant(organizerPage, participant);
        }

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
      });

      const initialEmailIdSet = new Set<string>();
      const revealUrlByEmail = new Map<string, string>();

      await test.step("2. Query Mailpit to verify 3 festive HTML emails and zero broken links", async () => {
        const initialEmails = await waitForMailpitMessages({
          recipientEmails: initialParticipants.map((p) => p.email),
          expectedCount: 3,
        });
        expect(initialEmails).toHaveLength(3);

        const participantByEmail = new Map(
          initialParticipants.map((p) => [p.email.toLowerCase(), p]),
        );

        for (const emailMessage of initialEmails) {
          initialEmailIdSet.add(emailMessage.ID);
          const toAddress = getPrimaryRecipientAddress(emailMessage);
          const giver = requireDefined(
            participantByEmail.get(toAddress),
            `Unexpected email recipient: ${toAddress}`,
          );
          expect(emailMessage.Subject).toBe(`Unwrap your Secret Santa Assignment for ${listName}`);
          expect(emailMessage.HTML).toContain(listName);
          expect(emailMessage.HTML).toContain(giver.name);
          expect(emailMessage.HTML).toContain("Unwrap Your Secret Santa Gift");

          const revealUrl = await extractAndVerifyRevealUrl(emailMessage, origin);
          revealUrlByEmail.set(toAddress, revealUrl);

          for (const other of initialParticipants) {
            if (other.email.toLowerCase() !== toAddress) {
              expect(emailMessage.HTML).not.toContain(other.name);
              expect(emailMessage.Text).not.toContain(other.name);
            }
          }
        }
        expect(revealUrlByEmail.size).toBe(3);
      });

      const unwrappingGiver = requireDefined(
        initialParticipants[0],
        "Missing initial participant fixture",
      );
      const unwrappingRevealUrl = requireDefined(
        revealUrlByEmail.get(unwrappingGiver.email.toLowerCase()),
        `Missing reveal URL for ${unwrappingGiver.email}`,
      );

      await test.step("3 & 4. Incognito sealed reveal (anti-prefetch), unwrap + live SSE, revisit & Replay Animation", async () => {
        const recipientContext = await browser.newContext({
          viewport: { width: 1280, height: 800 },
        });
        const recipientPage = await recipientContext.newPage();
        errorTracker.attach(recipientPage, "recipient");

        try {
          await recipientPage.goto(unwrappingRevealUrl);
          await expect(recipientPage.getByTestId("reveal-stage-card")).toBeVisible();
          await expect(
            recipientPage.getByRole("heading", {
              name: `Merry Christmas, ${unwrappingGiver.name}!`,
            }),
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

          await recipientPage.getByRole("button", { name: "Unwrap Your Secret Santa" }).click();

          await expect(recipientPage.getByTestId("reveal-recipient-card")).toBeVisible();
          const revealedName = (
            await recipientPage.getByTestId("revealed-recipient-name").innerText()
          ).trim();
          expect(revealedName).not.toBe(unwrappingGiver.name);
          const expectedRecipient = requireDefined(
            allParticipantsByName.get(revealedName),
            `Unknown revealed recipient: ${revealedName}`,
          );
          await expect(recipientPage.getByTestId("revealed-gift-hint")).toContainText(
            expectedRecipient.giftHint,
          );

          const replayButton = recipientPage.getByRole("button", { name: "Replay Animation" });
          await expect(replayButton).toBeVisible();
          await captureEvidence(recipientPage, "04-reveal-unwrapped.png");

          // Verify Organizer's `/lists/:id` updates live via SSE without reload
          await expect(giverRow).toContainText("Revealed");
          await expect(organizerPage.getByTestId("delivery-summary-strip")).toContainText("1 / 3");

          // Revisit same `/reveal/:token` -> immediate revealed card + non-vacuous Replay Animation check
          await recipientPage.reload();
          await expect(recipientPage.getByTestId("reveal-recipient-card")).toBeVisible();
          await expect(recipientPage.getByTestId("revealed-recipient-name")).toHaveText(
            revealedName,
          );
          await expect(replayButton).toBeVisible();
          await replayButton.click();
          await expect(replayButton).toBeHidden();
          await expect(replayButton).toBeVisible();
          await expect(recipientPage.getByTestId("revealed-recipient-name")).toHaveText(
            revealedName,
          );
        } finally {
          await recipientContext.close();
        }
      });

      await test.step("5. Spoiler Shield toggles, valid cycle check, Lock List, wrong passphrase rejection, and unlock", async () => {
        await expect(organizerPage.locator('[data-testid^="pairing-masked-"]')).toHaveCount(3);
        await expect(organizerPage.locator('[data-testid^="pairing-revealed-"]')).toHaveCount(0);

        await organizerPage
          .getByRole("button", { name: `Reveal assignment for ${unwrappingGiver.name}` })
          .click();
        await expect(organizerPage.locator('[data-testid^="pairing-revealed-"]')).toHaveCount(1);
        await expect(organizerPage.locator('[data-testid^="pairing-masked-"]')).toHaveCount(2);
        await organizerPage
          .getByRole("button", { name: `Hide assignment for ${unwrappingGiver.name}` })
          .click();
        await expect(organizerPage.locator('[data-testid^="pairing-revealed-"]')).toHaveCount(0);

        // Reveal All + prove single unbroken 3-node Hamiltonian cycle (no self-draws, no 2-cycles)
        const revealAllSwitch = organizerPage.getByRole("switch", {
          name: "Reveal All Assignments",
        });
        await revealAllSwitch.click();
        await expect(organizerPage.locator('[data-testid^="pairing-revealed-"]')).toHaveCount(3);

        const recipientByGiver = new Map<string, string>();
        for (const giver of initialParticipants) {
          const row = organizerPage
            .locator('[data-testid^="drawn-participant-row-"]')
            .filter({ hasText: giver.email });
          const pillText = (
            await row.locator('[data-testid^="pairing-revealed-"]').innerText()
          ).trim();
          const recipientName = pillText.replace(/^Buying for\s+/i, "").trim();
          expect(recipientName, `${giver.name} must not draw themselves`).not.toBe(giver.name);
          recipientByGiver.set(giver.name, recipientName);
        }
        expect(new Set(recipientByGiver.values()).size).toBe(3);

        const visited = new Set<string>();
        let cursor = unwrappingGiver.name;
        for (let step = 0; step < initialParticipants.length; step += 1) {
          visited.add(cursor);
          cursor = requireDefined(
            recipientByGiver.get(cursor),
            `Broken cycle edge from ${cursor}`,
          );
        }
        expect(visited.size).toBe(3);
        expect(cursor).toBe(unwrappingGiver.name);

        await revealAllSwitch.click();
        await expect(organizerPage.locator('[data-testid^="pairing-masked-"]')).toHaveCount(3);

        await organizerPage.getByRole("button", { name: "Lock List" }).click();
        await expect(
          organizerPage.getByRole("heading", { name: "Unlock Secret Santa List" }),
        ).toBeVisible();
        await captureEvidence(organizerPage, "05-passphrase-unlock-gate.png");

        await organizerPage
          .getByLabel("List Passphrase", { exact: true })
          .fill("wrong-passphrase-123");
        errorTracker.allowConsoleErrorOnce(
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
      });

      let newcomerRevealUrl = "";

      await test.step("6. Late-add 4th participant (Cycle Splice), selective Mailpit emails, and revoked old link", async () => {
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

        const matchedAffectedGivers = initialParticipants.filter((p) =>
          feedbackText.includes(p.name),
        );
        expect(
          matchedAffectedGivers,
          `Cycle Splice banner must name exactly one affected giver: "${feedbackText}"`,
        ).toHaveLength(1);
        const affectedGiver = requireDefined(
          matchedAffectedGivers[0],
          "Missing affected giver from Cycle Splice banner",
        );
        expect(affectedGiver.name).not.toBe(unwrappingGiver.name);

        await expect(organizerPage.getByTestId("delivery-summary-strip")).toContainText("4 / 4");

        const spliceEmails = await waitForMailpitMessages({
          recipientEmails: allRunEmails,
          excludeMessageIds: initialEmailIdSet,
          expectedCount: 2,
        });

        // Wait briefly to ensure no stray 3rd email is sent to unaffected givers
        await organizerPage.waitForTimeout(1000);
        const allMessagesAfterSplice = filterMailpitMessages(await listMailpitMessages(), {
          recipientEmails: allRunEmails,
          excludeMessageIds: initialEmailIdSet,
        });
        expect(allMessagesAfterSplice).toHaveLength(2);

        const spliceRecipients = new Set(spliceEmails.map((m) => getPrimaryRecipientAddress(m)));
        expect(spliceRecipients).toEqual(
          new Set([newcomer.email.toLowerCase(), affectedGiver.email.toLowerCase()]),
        );

        const newcomerEmail = requireDefined(
          spliceEmails.find(
            (m) => getPrimaryRecipientAddress(m) === newcomer.email.toLowerCase(),
          ),
          "Missing newcomer initial invite email",
        );
        const updatedGiverEmail = requireDefined(
          spliceEmails.find(
            (m) => getPrimaryRecipientAddress(m) === affectedGiver.email.toLowerCase(),
          ),
          "Missing affected giver updated notice email",
        );

        expect(newcomerEmail.Subject).toBe(`Unwrap your Secret Santa Assignment for ${listName}`);
        expect(updatedGiverEmail.Subject).toBe(`Updated Secret Santa Assignment for ${listName}`);
        expect(updatedGiverEmail.HTML).toContain("Your Secret Santa Assignment Has Been Updated");

        newcomerRevealUrl = await extractAndVerifyRevealUrl(newcomerEmail, origin);
        const affectedGiverNewRevealUrl = await extractAndVerifyRevealUrl(
          updatedGiverEmail,
          origin,
        );
        const affectedGiverOldRevealUrl = requireDefined(
          revealUrlByEmail.get(affectedGiver.email.toLowerCase()),
          `Missing old reveal URL for ${affectedGiver.email}`,
        );
        expect(affectedGiverNewRevealUrl).not.toBe(affectedGiverOldRevealUrl);

        const revokedContext = await browser.newContext({
          viewport: { width: 1280, height: 800 },
        });
        const revokedPage = await revokedContext.newPage();
        errorTracker.attach(revokedPage, "revoked-reveal");
        try {
          errorTracker.allowConsoleErrorOnce(
            /Failed to load resource: the server responded with a status of 404/i,
          );
          await revokedPage.goto(affectedGiverOldRevealUrl);
          await expect(revokedPage.getByTestId("reveal-not-found")).toBeVisible();
          await expect(
            revokedPage.getByRole("heading", { name: "This Reveal Link Is No Longer Active" }),
          ).toBeVisible();
          await captureEvidence(revokedPage, "06-reveal-revoked-link.png");

          await revokedPage.goto(affectedGiverNewRevealUrl);
          await expect(revokedPage.getByTestId("reveal-stage-card")).toBeVisible();
          await revokedPage.getByRole("button", { name: "Unwrap Your Secret Santa" }).click();
          await expect(revokedPage.getByTestId("revealed-recipient-name")).toHaveText(
            newcomer.name,
          );
          await expect(revokedPage.getByTestId("revealed-gift-hint")).toContainText(
            newcomer.giftHint,
          );
        } finally {
          await revokedContext.close();
        }
      });

      await test.step("7. Desktop & mobile viewports + Snowy Morning / Christmas Eve Hearth theme toggles + zero errors", async () => {
        await selectThemeMode(organizerPage, "Christmas Eve Hearth");
        await captureEvidence(organizerPage, "07-organizer-desktop-dark.png");
        await assertNoHorizontalOverflow(organizerPage, "list detail desktop dark");

        await organizerPage.setViewportSize({ width: 390, height: 844 });
        await assertNoHorizontalOverflow(organizerPage, "list detail mobile dark");
        await captureEvidence(organizerPage, "08-organizer-mobile-dark.png");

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

        const mobileRevealContext = await browser.newContext({
          viewport: { width: 390, height: 844 },
        });
        const mobileRevealPage = await mobileRevealContext.newPage();
        errorTracker.attach(mobileRevealPage, "mobile-reveal");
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
        expect(
          errorTracker.unmatchedAllowances(),
          "Expected negative HTTP console errors were not observed",
        ).toEqual([]);
      });
    } finally {
      await organizerContext.close();
    }
  });
});
