export interface MailpitAddress {
  readonly Name: string;
  readonly Address: string;
}

export interface MailpitMessageSummary {
  readonly ID: string;
  readonly MessageID: string;
  readonly From: MailpitAddress;
  readonly To: ReadonlyArray<MailpitAddress>;
  readonly Subject: string;
  readonly Created: string;
}

export interface MailpitMessageDetail extends MailpitMessageSummary {
  readonly HTML: string;
  readonly Text: string;
}

interface MailpitListResponse {
  readonly total: number;
  readonly messages_count: number;
  readonly messages: ReadonlyArray<MailpitMessageSummary>;
}

const DEFAULT_MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? "http://localhost:8025";

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export function getMailpitBaseUrl(): string {
  return trimTrailingSlash(DEFAULT_MAILPIT_URL);
}

export async function listMailpitMessages(limit = 200): Promise<ReadonlyArray<MailpitMessageSummary>> {
  const response = await fetch(`${getMailpitBaseUrl()}/api/v1/messages?limit=${limit}`);
  if (!response.ok) {
    throw new Error(`Mailpit list messages failed: HTTP ${response.status}`);
  }
  const payload = (await response.json()) as MailpitListResponse;
  return payload.messages ?? [];
}

export async function getMailpitMessage(id: string): Promise<MailpitMessageDetail> {
  const response = await fetch(`${getMailpitBaseUrl()}/api/v1/message/${encodeURIComponent(id)}`);
  if (!response.ok) {
    throw new Error(`Mailpit get message ${id} failed: HTTP ${response.status}`);
  }
  return (await response.json()) as MailpitMessageDetail;
}

export function getPrimaryRecipientAddress(message: MailpitMessageSummary): string {
  return (message.To[0]?.Address ?? "").toLowerCase();
}

export async function waitForMailpitMessages(options: {
  readonly recipientEmails: ReadonlyArray<string>;
  readonly excludeMessageIds?: ReadonlySet<string>;
  readonly expectedCount: number;
  readonly timeoutMs?: number;
  readonly pollIntervalMs?: number;
}): Promise<ReadonlyArray<MailpitMessageDetail>> {
  const normalizedRecipients = new Set(options.recipientEmails.map((email) => email.toLowerCase()));
  const excluded = options.excludeMessageIds ?? new Set<string>();
  const timeoutMs = options.timeoutMs ?? 20_000;
  const pollIntervalMs = options.pollIntervalMs ?? 250;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const summaries = await listMailpitMessages();
    const matching = summaries.filter((msg) => {
      if (excluded.has(msg.ID)) {
        return false;
      }
      return msg.To.some((recipient) => normalizedRecipients.has(recipient.Address.toLowerCase()));
    });

    if (matching.length >= options.expectedCount) {
      const details = await Promise.all(matching.map((msg) => getMailpitMessage(msg.ID)));
      return details;
    }

    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }

  const finalSummaries = await listMailpitMessages();
  const matched = finalSummaries.filter(
    (msg) =>
      !excluded.has(msg.ID) &&
      msg.To.some((recipient) => normalizedRecipients.has(recipient.Address.toLowerCase())),
  );
  throw new Error(
    `Timed out waiting for ${options.expectedCount} Mailpit message(s) for [${[...normalizedRecipients].join(", ")}]; found ${matched.length}.`,
  );
}

export function extractHrefLinksFromHtml(html: string): ReadonlyArray<string> {
  const hrefs: Array<string> = [];
  const regex = /href="([^"]+)"/gi;
  for (const match of html.matchAll(regex)) {
    const raw = match[1];
    if (raw) {
      hrefs.push(raw.replaceAll("&amp;", "&"));
    }
  }
  return hrefs;
}

export function extractRevealUrlFromEmail(message: MailpitMessageDetail, baseOrigin: string): string {
  const expectedPrefix = `${trimTrailingSlash(baseOrigin)}/reveal/`;
  const hrefs = extractHrefLinksFromHtml(message.HTML);
  if (hrefs.length === 0) {
    throw new Error(`Email ${message.ID} (${message.Subject}) contains no href links in HTML.`);
  }

  for (const href of hrefs) {
    let parsed: URL;
    try {
      parsed = new URL(href);
    } catch {
      throw new Error(`Broken href URL in email ${message.ID}: "${href}"`);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`Unexpected link protocol in email ${message.ID}: "${href}"`);
    }
  }

  const revealHref = hrefs.find((href) => href.startsWith(expectedPrefix));
  if (!revealHref) {
    throw new Error(
      `Email ${message.ID} missing reveal link starting with "${expectedPrefix}". Found: ${hrefs.join(", ")}`,
    );
  }

  const tokenSegment = revealHref.slice(expectedPrefix.length);
  if (tokenSegment.length < 16 || tokenSegment.includes("/")) {
    throw new Error(`Email ${message.ID} has suspicious reveal token segment: "${tokenSegment}"`);
  }

  if (!message.Text.includes(revealHref)) {
    throw new Error(`Email ${message.ID} plain-text body does not contain reveal URL "${revealHref}".`);
  }

  return revealHref;
}
