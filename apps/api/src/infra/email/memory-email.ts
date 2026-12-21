import type {
  EmailPort,
  SendEmailInput,
  SendEmailResult,
  SentEmailRecord,
} from "@/core/ports/email";

export interface MemoryEmailAdapterOptions {
  readonly from: string;
}

export class MemoryEmailAdapter implements EmailPort {
  private readonly from: string;
  private readonly messages: SentEmailRecord[] = [];
  private nextError: Error | null = null;
  private onSendHook?: (message: SendEmailInput) => Promise<void> | void;

  constructor(options: MemoryEmailAdapterOptions) {
    this.from = options.from;
  }

  setNextError(error: Error | null): void {
    this.nextError = error;
  }

  setOnSendHook(hook: ((message: SendEmailInput) => Promise<void> | void) | undefined): void {
    this.onSendHook = hook;
  }

  async send(message: SendEmailInput, signal?: AbortSignal): Promise<SendEmailResult> {
    if (signal?.aborted) {
      throw new Error("Email delivery aborted");
    }

    if (this.onSendHook) {
      await this.onSendHook(message);
    }

    if (signal?.aborted) {
      throw new Error("Email delivery aborted");
    }

    if (this.nextError) {
      const err = this.nextError;
      this.nextError = null;
      throw err;
    }

    const messageId = `<mem-${crypto.randomUUID()}@secret-santa.test>`;
    this.messages.push({
      ...message,
      from: this.from,
      sentAt: new Date(),
      messageId,
    });

    return { messageId };
  }

  getSentMessages(): readonly SentEmailRecord[] {
    return this.messages.map(entry => ({ ...entry }));
  }

  clear(): void {
    this.messages.length = 0;
    this.nextError = null;
    this.onSendHook = undefined;
  }
}
