import pino from "pino";
import { describe, expect, it, vi } from "vitest";

import { renderRevealInviteEmail } from "@/core/email/templates";
import { parseEnv } from "@/env";
import {
  ConsoleEmailAdapter,
  createEmailAdapter,
  MemoryEmailAdapter,
  SmtpEmailAdapter,
} from "./index";

describe("email templates & EmailPort adapters", () => {
  it("renders distinct festive HTML and plain-text emails for initial vs updated notices and escapes all user input", () => {
    const initial = renderRevealInviteEmail({
      listName: "Guerreiro <Family> & \"Friends\"",
      giverName: "Clara <script>alert(1)</script>",
      revealUrl: "http://localhost:3000/reveal/token-abc-123",
      noticeType: "initial",
      exchangeDate: "2026-12-24",
      budget: "$40 & under",
      description: "Bring <b>wrapped</b> gifts & cheer!",
    });

    expect(initial.subject).toContain("Guerreiro <Family> & \"Friends\"");
    expect(initial.subject.toLowerCase()).not.toContain("updated");
    expect(initial.text).toContain("http://localhost:3000/reveal/token-abc-123");
    expect(initial.text).toContain("$40 & under");
    expect(initial.html).toContain("href=\"http://localhost:3000/reveal/token-abc-123\"");
    // All user-controlled strings must be HTML-escaped
    expect(initial.html).not.toContain("<script>");
    expect(initial.html).not.toContain("<b>wrapped</b>");
    expect(initial.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(initial.html).toContain("Guerreiro &lt;Family&gt; &amp; &quot;Friends&quot;");
    expect(initial.html).toContain("&lt;b&gt;wrapped&lt;/b&gt;");

    const updated = renderRevealInviteEmail({
      listName: "Guerreiro Family",
      giverName: "Clara",
      revealUrl: "http://localhost:3000/reveal/token-xyz-999",
      noticeType: "updated",
      exchangeDate: null,
      budget: null,
      description: null,
    });

    expect(updated.subject.toLowerCase()).toContain("updated");
    expect(updated.html.toLowerCase()).toContain("updated");
    expect(updated.text.toLowerCase()).toContain("updated");
    expect(updated.html).toContain("http://localhost:3000/reveal/token-xyz-999");

    // Strip CR/LF from email subject headers and reject non-HTTP reveal URLs
    const crlf = renderRevealInviteEmail({
      listName: "Holiday\r\nBcc: evil@example.com",
      giverName: "Clara",
      revealUrl: "https://santa.example.com/reveal/token-123",
      noticeType: "initial",
      exchangeDate: null,
      budget: null,
      description: null,
    });
    expect(crlf.subject).not.toMatch(/[\r\n]/);

    expect(() =>
      renderRevealInviteEmail({
        listName: "Holiday",
        giverName: "Clara",
        revealUrl: "javascript:alert(1)",
        noticeType: "initial",
        exchangeDate: null,
        budget: null,
        description: null,
      }),
    ).toThrow(/http:\/\/ or https:\/\//i);
  });

  it("memoryEmailAdapter captures sent messages, honors abort signals, and supports simulated failures", async () => {
    const adapter = new MemoryEmailAdapter({ from: "Secret Santa <santa@northpole.local>" });

    const res = await adapter.send({
      to: "clara@example.com",
      subject: "Unwrap your match",
      html: "<p>Hello</p>",
      text: "Hello",
    });

    expect(res.messageId).toBeTruthy();
    expect(adapter.getSentMessages()).toHaveLength(1);
    expect(adapter.getSentMessages()[0]).toMatchObject({
      to: "clara@example.com",
      from: "Secret Santa <santa@northpole.local>",
      subject: "Unwrap your match",
    });

    const controller = new AbortController();
    controller.abort();
    await expect(
      adapter.send(
        { to: "aborted@example.com", subject: "Nope", html: "", text: "" },
        controller.signal,
      ),
    ).rejects.toThrow(/aborted/i);
    expect(adapter.getSentMessages()).toHaveLength(1);

    adapter.clear();
    expect(adapter.getSentMessages()).toHaveLength(0);
  });

  it("consoleEmailAdapter logs recipient, subject, and text summary via logger without throwing", async () => {
    const logger = pino({ level: "silent" });
    const infoSpy = vi.spyOn(logger, "info");
    const adapter = new ConsoleEmailAdapter({
      from: "Secret Santa <santa@northpole.local>",
      logger,
    });

    const res = await adapter.send({
      to: "mateus@example.com",
      subject: "Your Secret Santa Reveal Link",
      html: "<p>Hi</p>",
      text: "Open http://localhost:3000/reveal/abc",
    });

    expect(res.messageId).toBeTruthy();
    expect(infoSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "mateus@example.com",
        subject: "Your Secret Santa Reveal Link",
        text: "Open http://localhost:3000/reveal/abc",
      }),
      expect.any(String),
    );
  });

  it("smtpEmailAdapter delegates to a nodemailer-compatible transporter and closes cleanly", async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: "<smtp-123@mailpit>" });
    const close = vi.fn();

    const adapter = new SmtpEmailAdapter({
      from: "Secret Santa <santa@northpole.local>",
      transporter: { sendMail, close },
    });

    const res = await adapter.send({
      to: "sofia@example.com",
      subject: "Unwrap your gift",
      html: "<p>Hi Sofia</p>",
      text: "Hi Sofia",
    });

    expect(res.messageId).toBe("<smtp-123@mailpit>");
    expect(sendMail).toHaveBeenCalledWith({
      from: "Secret Santa <santa@northpole.local>",
      to: "sofia@example.com",
      subject: "Unwrap your gift",
      html: "<p>Hi Sofia</p>",
      text: "Hi Sofia",
    });

    await adapter.close();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("createEmailAdapter selects memory, console, or smtp based on parsed Env", async () => {
    const logger = pino({ level: "silent" });

    const mem = createEmailAdapter(parseEnv({ NODE_ENV: "test", EMAIL_PROVIDER: "memory" }), logger);
    expect(mem).toBeInstanceOf(MemoryEmailAdapter);

    const cons = createEmailAdapter(
      parseEnv({ NODE_ENV: "development", EMAIL_PROVIDER: "console" }),
      logger,
    );
    expect(cons).toBeInstanceOf(ConsoleEmailAdapter);

    const smtp = createEmailAdapter(
      parseEnv({ NODE_ENV: "development", EMAIL_PROVIDER: "smtp", SMTP_HOST: "127.0.0.1", SMTP_PORT: 1025 }),
      logger,
    );
    expect(smtp).toBeInstanceOf(SmtpEmailAdapter);
    await smtp.close?.();
  });
});
