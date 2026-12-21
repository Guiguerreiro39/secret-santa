# Async EmailPort with Mailpit local parity

We introduce `EmailPort` (`apps/api/src/core/ports/email.ts`) executed asynchronously via the existing `QueuePort` with three zero-lock-in adapters: `MemoryEmailAdapter` (unit/API tests), `ConsoleEmailAdapter` (zero-infra local fallback), and `SmtpEmailAdapter` (`nodemailer`, pre-wired to a local Mailpit container in `docker-compose.yml` and configurable via `SMTP_*` env vars in production).

## Considered Options
- **Synchronous email sending inside HTTP handlers:** Rejected because SMTP latency and partial provider failures would stall or corrupt draw mutations.
- **Vendor-locked SaaS SDK (e.g., Resend SDK only):** Rejected because it requires paid/external API keys to test end-to-end and couples the codebase to a single provider.

## Consequences
- Automated Playwright E2E tests verify real rendered HTML emails and live reveal URLs against Mailpit's HTTP API with zero external credentials.
- Production deployments can point `SMTP_*` at any standard provider (Resend SMTP, Postmark, Brevo, SES, or Gmail App Password) without code changes.
