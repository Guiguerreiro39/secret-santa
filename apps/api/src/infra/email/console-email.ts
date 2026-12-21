import type { Logger } from "pino";

import type { EmailPort, SendEmailInput, SendEmailResult } from "@/core/ports/email";

export interface ConsoleEmailAdapterOptions {
  readonly from: string;
  readonly logger: Logger;
}

export class ConsoleEmailAdapter implements EmailPort {
  private readonly from: string;
  private readonly logger: Logger;

  constructor(options: ConsoleEmailAdapterOptions) {
    this.from = options.from;
    this.logger = options.logger;
  }

  async send(message: SendEmailInput, signal?: AbortSignal): Promise<SendEmailResult> {
    if (signal?.aborted) {
      throw new Error("Email delivery aborted");
    }

    const messageId = `<console-${crypto.randomUUID()}@secret-santa.local>`;
    this.logger.info(
      {
        messageId,
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
      },
      "ConsoleEmailAdapter captured outgoing reveal invite",
    );

    return { messageId };
  }
}
