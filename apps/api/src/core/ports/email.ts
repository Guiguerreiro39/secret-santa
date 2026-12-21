export type RevealNoticeType = "initial" | "updated";

export interface SendEmailInput {
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly replyTo?: string;
}

export interface SendEmailResult {
  readonly messageId: string;
}

export interface SentEmailRecord extends SendEmailInput {
  readonly from: string;
  readonly sentAt: Date;
  readonly messageId: string;
}

export interface EmailPort {
  send: (message: SendEmailInput, signal?: AbortSignal) => Promise<SendEmailResult>;
  close?: () => Promise<void>;
  getSentMessages?: () => readonly SentEmailRecord[];
  clear?: () => void;
}
