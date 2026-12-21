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

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseAddress(raw: unknown): MailpitAddress {
  if (!isRecord(raw) || typeof raw.Address !== "string") {
    throw new Error("Invalid Mailpit address object");
  }
  return {
    Name: typeof raw.Name === "string" ? raw.Name : "",
    Address: raw.Address,
  };
}

function parseMessageSummary(raw: unknown): MailpitMessageSummary {
  if (
    !isRecord(raw) ||
    typeof raw.ID !== "string" ||
    typeof raw.Subject !== "string" ||
    !Array.isArray(raw.To)
  ) {
    throw new Error("Invalid Mailpit message summary payload");
  }
  return {
    ID: raw.ID,
    MessageID: typeof raw.MessageID === "string" ? raw.MessageID : "",
    From: isRecord(raw.From) ? parseAddress(raw.From) : { Name: "", Address: "" },
    To: raw.To.map(parseAddress),
    Subject: raw.Subject,
    Created: typeof raw.Created === "string" ? raw.Created : "",
  };
}

function parseMessageDetail(raw: unknown): MailpitMessageDetail {
  const summary = parseMessageSummary(raw);
  if (!isRecord(raw) || typeof raw.HTML !== "string" || typeof raw.Text !== "string") {
    throw new Error(`Invalid Mailpit message detail payload for ${summary.ID}`);
  }
  return {
    ...summary,
    HTML: raw.HTML,
    Text: raw.Text,
  };
}

export function getMailpitBaseUrl(): string {
  return trimTrailingSlash(process.env.E2E_MAILPIT_URL ?? "http://localhost:8025");
}

export async function listMailpitMessages(
  limit = 200,
): Promise<ReadonlyArray<MailpitMessageSummary>> {
  const response = await fetch(`${getMailpitBaseUrl()}/api/v1/messages?limit=${limit}`);
  if (!response.ok) {
    throw new Error(`Mailpit list messages failed: HTTP ${response.status}`);
  }
  const payload: unknown = await response.json();
  if (!isRecord(payload)) {
    throw new Error("Invalid Mailpit list response");
  }
  if (!Array.isArray(payload.messages)) {
    return [];
  }
  return payload.messages.map(parseMessageSummary);
}

export async function getMailpitMessage(id: string): Promise<MailpitMessageDetail> {
  const response = await fetch(`${getMailpitBaseUrl()}/api/v1/message/${encodeURIComponent(id)}`);
  if (!response.ok) {
    throw new Error(`Mailpit get message ${id} failed: HTTP ${response.status}`);
  }
  const payload: unknown = await response.json();
  return parseMessageDetail(payload);
}

export function getPrimaryRecipientAddress(message: MailpitMessageSummary): string {
  return (message.To[0]?.Address ?? "").toLowerCase();
}

export function filterMailpitMessages(
  messages: ReadonlyArray<MailpitMessageSummary>,
  options: {
    readonly recipientEmails: ReadonlyArray<string>;
    readonly excludeMessageIds?: ReadonlySet<string>;
  },
): ReadonlyArray<MailpitMessageSummary> {
  const normalizedRecipients = new Set(options.recipientEmails.map((email) => email.toLowerCase()));
  const excluded = options.excludeMessageIds ?? new Set<string>();
  return messages.filter(
    (msg) =>
      !excluded.has(msg.ID) &&
      msg.To.some((recipient) => normalizedRecipients.has(recipient.Address.toLowerCase())),
  );
}

export async function waitForMailpitMessages(options: {
  readonly recipientEmails: ReadonlyArray<string>;
  readonly excludeMessageIds?: ReadonlySet<string>;
  readonly expectedCount: number;
  readonly timeoutMs?: number;
  readonly pollIntervalMs?: number;
}): Promise<ReadonlyArray<MailpitMessageDetail>> {
  const timeoutMs = options.timeoutMs ?? 20_000;
  const pollIntervalMs = options.pollIntervalMs ?? 250;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const summaries = await listMailpitMessages();
    const matching = filterMailpitMessages(summaries, options);

    if (matching.length >= options.expectedCount) {
      return Promise.all(matching.map((msg) => getMailpitMessage(msg.ID)));
    }

    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }

  const finalSummaries = await listMailpitMessages();
  const matched = filterMailpitMessages(finalSummaries, options);
  throw new Error(
    `Timed out waiting for ${options.expectedCount} Mailpit message(s) for [${options.recipientEmails.join(", ")}]; found ${matched.length}.`,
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

export async function extractAndVerifyRevealUrl(
  message: MailpitMessageDetail,
  baseOrigin: string,
): Promise<string> {
  const expectedPrefix = `${trimTrailingSlash(baseOrigin)}/reveal/`;
  const hrefs = extractHrefLinksFromHtml(message.HTML);
  if (hrefs.length === 0) {
    throw new Error(`Email ${message.ID} (${message.Subject}) contains no href links in HTML.`);
  }

  const uniqueHrefs = [...new Set(hrefs)];
  for (const href of uniqueHrefs) {
    let parsed: URL;
    try {
      parsed = new URL(href);
    } catch {
      throw new Error(`Broken href URL in email ${message.ID}: "${href}"`);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`Unexpected link protocol in email ${message.ID}: "${href}"`);
    }
    const probe = await fetch(href, { redirect: "follow" });
    if (!probe.ok) {
      throw new Error(`Broken link in email ${message.ID}: "${href}" returned HTTP ${probe.status}`);
    }
  }

  const revealHref = uniqueHrefs.find((href) => href.startsWith(expectedPrefix));
  if (!revealHref) {
    throw new Error(
      `Email ${message.ID} missing reveal link starting with "${expectedPrefix}". Found: ${uniqueHrefs.join(", ")}`,
    );
  }

  const tokenSegment = revealHref.slice(expectedPrefix.length);
  if (tokenSegment.length < 16 || tokenSegment.includes("/")) {
    throw new Error(`Email ${message.ID} has suspicious reveal token segment: "${tokenSegment}"`);
  }

  if (!message.Text.includes(revealHref)) {
    throw new Error(
      `Email ${message.ID} plain-text body does not contain reveal URL "${revealHref}".`,
    );
  }

  return revealHref;
}
