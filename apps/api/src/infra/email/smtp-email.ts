import type { EmailPort, SendEmailInput, SendEmailResult } from "@/core/ports/email";
import nodemailer from "nodemailer";

const DEFAULT_SMTP_CONNECTION_TIMEOUT_MS = 10_000;
const DEFAULT_SMTP_GREETING_TIMEOUT_MS = 10_000;
const DEFAULT_SMTP_SOCKET_TIMEOUT_MS = 30_000;

export interface SmtpTransporterLike {
  sendMail: (mail: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text: string;
  }) => Promise<{ messageId?: string }>;
  close?: () => void;
}

export interface SmtpEmailAdapterOptions {
  readonly from: string;
  readonly host?: string;
  readonly port?: number;
  readonly secure?: boolean;
  readonly user?: string;
  readonly pass?: string;
  readonly transporter?: SmtpTransporterLike;
}

export class SmtpEmailAdapter implements EmailPort {
  private readonly from: string;
  private readonly transporter: SmtpTransporterLike;

  constructor(options: SmtpEmailAdapterOptions) {
    this.from = options.from;
    this.transporter = options.transporter ?? nodemailer.createTransport({
      host: options.host,
      port: options.port ?? 1025,
      secure: options.secure ?? false,
      connectionTimeout: DEFAULT_SMTP_CONNECTION_TIMEOUT_MS,
      greetingTimeout: DEFAULT_SMTP_GREETING_TIMEOUT_MS,
      socketTimeout: DEFAULT_SMTP_SOCKET_TIMEOUT_MS,
      ...(options.user && options.pass
        ? {
            auth: {
              user: options.user,
              pass: options.pass,
            },
          }
        : {}),
    });
  }

  async send(message: SendEmailInput, signal?: AbortSignal): Promise<SendEmailResult> {
    if (signal?.aborted) {
      throw new Error("Email delivery aborted");
    }

    const info = await this.transporter.sendMail({
      from: this.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });

    return {
      messageId: info.messageId ?? `<smtp-${crypto.randomUUID()}@secret-santa>`,
    };
  }

  async close(): Promise<void> {
    this.transporter.close?.();
  }
}
