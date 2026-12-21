import type { Logger } from "pino";

import type { EmailPort } from "@/core/ports/email";
import type { Env } from "@/env";
import { ConsoleEmailAdapter } from "./console-email";
import { MemoryEmailAdapter } from "./memory-email";
import { SmtpEmailAdapter } from "./smtp-email";

export { ConsoleEmailAdapter } from "./console-email";
export { MemoryEmailAdapter } from "./memory-email";
export { SmtpEmailAdapter } from "./smtp-email";

export function createEmailAdapter(env: Env, logger: Logger): EmailPort {
  switch (env.EMAIL_PROVIDER) {
    case "memory":
      return new MemoryEmailAdapter({ from: env.SMTP_FROM });
    case "console":
      return new ConsoleEmailAdapter({ from: env.SMTP_FROM, logger });
    case "smtp":
      return new SmtpEmailAdapter({
        from: env.SMTP_FROM,
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      });
  }
}
