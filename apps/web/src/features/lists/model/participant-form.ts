import * as Validation from "@effect/ui/Validation";
import * as Option from "effect/Option";
import {
  extractApiFormFailure,
  type NormalizedListFormFailure,
} from "#features/lists/model/list-form";
import type { AnyApiError, ApiErrorDetailIssue } from "#shared/api/errors";
import { type ApplyValidationIssuesResult, applyApiFormError } from "#shared/ui/form";

export const MIN_PARTICIPANTS_TO_DRAW = 3;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidParticipantEmail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 254 && EMAIL_PATTERN.test(trimmed);
}

export const PARTICIPANT_VALIDATION_FIELDS = {
  name: {
    required: "Participant name is required",
    rules: [
      [(value: string) => value.trim().length > 0, "Participant name is required"] as const,
      [
        (value: string) => value.trim().length <= 120,
        "Participant name must be 120 characters or fewer",
      ] as const,
    ],
  },
  email: {
    required: "Email address is required",
    rules: [
      [(value: string) => value.trim().length > 0, "Email address is required"] as const,
      [
        (value: string) => value.trim().length <= 254,
        "Email address must be 254 characters or fewer",
      ] as const,
      [isValidParticipantEmail, "Enter a valid email address"] as const,
    ],
  },
  giftHint: {
    rules: [
      [
        (value: string) => value.trim().length <= 500,
        "Gift hint must be 500 characters or fewer",
      ] as const,
    ],
  },
} as const;

export const ParticipantValidation = Validation.make(PARTICIPANT_VALIDATION_FIELDS, {
  mode: "onBlur",
});
export type ParticipantFormState = typeof ParticipantValidation.State.Type;
export type ParticipantFormValues = ParticipantFormState["values"];

export interface NormalizedParticipantFormFailure extends NormalizedListFormFailure {
  readonly code?: string | undefined;
}

export function extractParticipantApiFormFailure(
  err: AnyApiError,
  options: {
    readonly fallbackMessage: string;
    readonly rateLimitMessage?: string | undefined;
  },
): NormalizedParticipantFormFailure {
  const base = extractApiFormFailure(err, options);
  const code = "code" in err && typeof err.code === "string" ? err.code : undefined;
  return {
    ...base,
    ...(code !== undefined ? { code } : {}),
  };
}

/**
 * Routes `409 DUPLICATE_EMAIL` directly onto the `email` field for crisp inline recovery,
 * and delegates `422` field issues or other errors to `applyApiFormError`.
 */
export function applyParticipantApiFormError(
  state: ParticipantFormState,
  error: {
    readonly status?: number | undefined;
    readonly code?: string | undefined;
    readonly message: string;
    readonly issues?: ReadonlyArray<ApiErrorDetailIssue> | undefined;
  },
): ApplyValidationIssuesResult<ParticipantFormValues> {
  if (error.code === "DUPLICATE_EMAIL" || (error.status === 409 && error.code === undefined)) {
    return {
      state: ParticipantValidation.reject(state, {
        email: [error.message],
      }),
      formError: Option.none(),
      hasFieldErrors: true,
    };
  }

  return applyApiFormError(ParticipantValidation, state, {
    _tag: error.status === 422 ? "ValidationError" : "ApiError",
    status: error.status,
    message: error.message,
    issues: error.issues,
  });
}

export interface ReadinessSummary {
  readonly count: number;
  readonly clamped: number;
  readonly remaining: number;
  readonly ready: boolean;
  readonly barWidthClass: "w-0" | "w-1/3" | "w-2/3" | "w-full";
  readonly badgeText: string;
  readonly summaryText: string;
}

export function getParticipantReadiness(count: number): ReadinessSummary {
  const clamped = Math.max(0, Math.min(MIN_PARTICIPANTS_TO_DRAW, count));
  const remaining = Math.max(0, MIN_PARTICIPANTS_TO_DRAW - count);
  const ready = count >= MIN_PARTICIPANTS_TO_DRAW;
  const badgeText = count === 1 ? "1 Participant" : `${count} Participants`;

  let barWidthClass: ReadinessSummary["barWidthClass"] = "w-full";
  if (clamped === 0) {
    barWidthClass = "w-0";
  } else if (clamped === 1) {
    barWidthClass = "w-1/3";
  } else if (clamped === 2) {
    barWidthClass = "w-2/3";
  }

  let summaryText: string;
  if (ready) {
    summaryText = `Ready to draw! ${count} Participants on the list.`;
  } else if (count === 0) {
    summaryText = "0 of 3 Participants added — add 3 people to unlock the Secret Santa draw.";
  } else {
    summaryText = `${count} of 3 Participants added — add ${remaining} more to unlock the Secret Santa draw.`;
  }

  return {
    count,
    clamped,
    remaining,
    ready,
    barWidthClass,
    badgeText,
    summaryText,
  };
}

export function getParticipantInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) {
    return "?";
  }
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return `${first}${second}`.toUpperCase();
}
