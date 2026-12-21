import * as Schema from "effect/Schema";
import type { AnyApiError, ApiErrorDetailIssue } from "#shared/api/errors";

export const ListRequestGuardSchema = Schema.Struct({
  seq: Schema.Number,
  listId: Schema.String,
});
export type ListRequestGuard = typeof ListRequestGuardSchema.Type;

export function isMatchingListGuard(
  currentSeq: number,
  currentListId: string,
  guard: ListRequestGuard,
): boolean {
  return guard.seq === currentSeq && guard.listId === currentListId;
}

export const LIST_DETAILS_VALIDATION_FIELDS = {
  name: {
    required: "List name is required",
    rules: [
      [(value: string) => value.trim().length > 0, "List name is required"] as const,
      [
        (value: string) => value.trim().length <= 120,
        "List name must be 120 characters or fewer",
      ] as const,
    ],
  },
  exchangeDate: {
    rules: [
      [
        (value: string) => value.trim().length <= 64,
        "Exchange date must be 64 characters or fewer",
      ] as const,
    ],
  },
  budget: {
    rules: [
      [
        (value: string) => value.trim().length <= 64,
        "Budget must be 64 characters or fewer",
      ] as const,
    ],
  },
  description: {
    rules: [
      [
        (value: string) => value.trim().length <= 1000,
        "Holiday message must be 1,000 characters or fewer",
      ] as const,
    ],
  },
} as const;

export function trimToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export interface NormalizedListFormFailure {
  readonly status?: number | undefined;
  readonly message: string;
  readonly issues?: ReadonlyArray<ApiErrorDetailIssue> | undefined;
}

export function extractApiFormFailure(
  err: AnyApiError,
  options: {
    readonly fallbackMessage: string;
    readonly rateLimitMessage?: string | undefined;
  },
): NormalizedListFormFailure {
  const message =
    err._tag === "RateLimitedError"
      ? (options.rateLimitMessage ??
        "Too many attempts right now. Please wait a moment and try again.")
      : "message" in err && typeof err.message === "string" && err.message.trim().length > 0
        ? err.message
        : options.fallbackMessage;
  const status = "status" in err && typeof err.status === "number" ? err.status : undefined;
  const issues = err._tag === "ValidationError" ? err.issues : undefined;

  return {
    ...(status !== undefined ? { status } : {}),
    message,
    ...(issues !== undefined ? { issues } : {}),
  };
}
