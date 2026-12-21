import type { RevealNoticeType } from "@/core/ports/email";

export interface RevealInviteTemplateInput {
  readonly listName: string;
  readonly giverName: string;
  readonly revealUrl: string;
  readonly noticeType: RevealNoticeType;
  readonly exchangeDate: string | null;
  readonly budget: string | null;
  readonly description: string | null;
}

export interface RenderedEmailContent {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;");
}

function assertSafeHttpUrl(url: string): string {
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Reveal URL must use http:// or https:// protocol");
  }
  return parsed.toString();
}

export function buildRevealUrl(appPublicUrl: string, plaintextToken: string): string {
  const base = appPublicUrl.replace(/\/+$/, "");
  return `${base}/reveal/${encodeURIComponent(plaintextToken)}`;
}

function sanitizeHeaderText(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function renderRevealInviteEmail(input: RevealInviteTemplateInput): RenderedEmailContent {
  const safeUrl = assertSafeHttpUrl(input.revealUrl);
  const safeSubjectListName = sanitizeHeaderText(input.listName);
  const escapedListName = escapeHtml(input.listName);
  const escapedGiverName = escapeHtml(input.giverName);
  const escapedUrl = escapeHtml(safeUrl);
  const escapedDate = input.exchangeDate ? escapeHtml(input.exchangeDate) : null;
  const escapedBudget = input.budget ? escapeHtml(input.budget) : null;
  const escapedDescription = input.description ? escapeHtml(input.description) : null;

  const isUpdated = input.noticeType === "updated";

  const subject = isUpdated
    ? `Updated Secret Santa Assignment for ${safeSubjectListName}`
    : `Unwrap your Secret Santa Assignment for ${safeSubjectListName}`;

  const headline = isUpdated
    ? "Your Secret Santa Assignment Has Been Updated"
    : "Your Secret Santa Gift Awaits";

  const leadText = isUpdated
    ? `Hi ${input.giverName}, the Organizer updated the roster for ${input.listName}, so you have a fresh Secret Santa Assignment. Any previous Reveal Link is no longer active—use the new link below to unwrap your current recipient.`
    : `Hi ${input.giverName}, names have been drawn for ${input.listName}! Open your personal Reveal Link below to unwrap your Christmas gift and discover who you are buying for.`;

  const leadHtml = isUpdated
    ? `Hi <strong>${escapedGiverName}</strong>, the Organizer updated the roster for <strong>${escapedListName}</strong>, so you have a fresh Secret Santa Assignment. Any previous Reveal Link is no longer active&mdash;use the new link below to unwrap your current recipient.`
    : `Hi <strong>${escapedGiverName}</strong>, names have been drawn for <strong>${escapedListName}</strong>! Open your personal Reveal Link below to unwrap your Christmas gift and discover who you are buying for.`;

  const ctaLabel = isUpdated ? "Unwrap Your Updated Assignment" : "Unwrap Your Secret Santa Gift";

  const detailItemsHtml: string[] = [];
  const detailLinesText: string[] = [];

  if (escapedDate && input.exchangeDate) {
    detailItemsHtml.push(
      `<tr><td style="padding:4px 0;color:#4a5d54;font-size:14px;"><strong style="color:#1e352b;">Exchange Date:</strong> ${escapedDate}</td></tr>`,
    );
    detailLinesText.push(`Exchange Date: ${input.exchangeDate}`);
  }
  if (escapedBudget && input.budget) {
    detailItemsHtml.push(
      `<tr><td style="padding:4px 0;color:#4a5d54;font-size:14px;"><strong style="color:#1e352b;">Budget:</strong> ${escapedBudget}</td></tr>`,
    );
    detailLinesText.push(`Budget: ${input.budget}`);
  }
  if (escapedDescription && input.description) {
    detailItemsHtml.push(
      `<tr><td style="padding:8px 0 4px;color:#1e352b;font-size:14px;line-height:1.5;">${escapedDescription}</td></tr>`,
    );
    detailLinesText.push(`Note from the Organizer: ${input.description}`);
  }

  const detailsBlockHtml = detailItemsHtml.length > 0
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background-color:#f6f3eb;border:1px solid #dfd8ca;border-radius:12px;padding:14px 18px;">
        ${detailItemsHtml.join("\n        ")}
      </table>`
    : "";

  const bannerColor = isUpdated ? "#8a5a14" : "#9c1f24";
  const badgeText = isUpdated ? "Updated Assignment Notice" : "Secret Santa Draw";

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#faf8f3;font-family:Nunito,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e352b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#faf8f3;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #dfd8ca;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background-color:${bannerColor};padding:20px 28px;color:#ffffff;">
                <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">${badgeText}</p>
                <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.3;font-weight:700;">${escapedListName}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h2 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:20px;line-height:1.35;color:#1e352b;">${headline}</h2>
                <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#2f443a;">${leadHtml}</p>
                ${detailsBlockHtml}
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0;">
                  <tr>
                    <td align="center" style="border-radius:12px;background-color:#9c1f24;">
                      <a href="${escapedUrl}" style="display:inline-block;padding:14px 24px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;">${ctaLabel}</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#4a5d54;">
                  This Reveal Link is private to you&mdash;don&apos;t forward it so the holiday surprise stays safe!
                </p>
                <p style="margin:0;font-size:12px;line-height:1.5;color:#5a6d64;word-break:break-all;">
                  If the button doesn&apos;t open, paste this link in your browser:<br />
                  <a href="${escapedUrl}" style="color:#2b6248;">${escapedUrl}</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textParts = [
    `${badgeText} — ${input.listName}`,
    "",
    headline,
    "",
    leadText,
    ...(detailLinesText.length > 0 ? ["", ...detailLinesText] : []),
    "",
    `${ctaLabel}: ${safeUrl}`,
    "",
    "Keep this personal Reveal Link private so the Secret Santa surprise stays safe!",
  ];

  return {
    subject,
    html,
    text: textParts.join("\n"),
  };
}
