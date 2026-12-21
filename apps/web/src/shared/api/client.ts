import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as HttpClientError from "effect/http/HttpClientError";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { reportDomainOrDefectError } from "#shared/observability/error-reporting";
import {
  type AnyApiError,
  clampUndeclaredStatusError,
  type MapOpenApiError,
  normalizeClientFailure,
} from "./errors.ts";
import {
  type CreateList201,
  type CreateListRequestJson,
  type CreateParticipant201,
  type CreateParticipantRequestJson,
  type DeleteParticipant200,
  type DrawList200,
  type GetHealth200,
  type GetList200,
  type GetParticipantRevealLink200,
  type GetReady200,
  type GetReveal200,
  type GetRoot200,
  type LockList200,
  make as makeGeneratedClient,
  type OperationConfig,
  type RedrawList200,
  type ResendListEmails200,
  type ResendListEmailsRequestJson,
  type ResendParticipantEmail200,
  type ResetList200,
  type SecretSantaApiClient,
  type UnlockList200,
  type UnlockListRequestJson,
  type UnwrapReveal200,
  type UpdateList200,
  type UpdateListRequestJson,
  type UpdateParticipant200,
  type UpdateParticipantRequestJson,
  type WithOptionalResponse,
} from "./generated/client.ts";
import { ApiHttpClient } from "./http-client.ts";
import { UnauthorizedHandler, type UnauthorizedHandlerShape } from "./unauthorized-handler.ts";

export const SecretSantaListStatusSchema = Schema.Literals(["draft", "drawn"]);
export type SecretSantaListStatus = typeof SecretSantaListStatusSchema.Type;

export const AssignmentEmailStatusSchema = Schema.Literals(["pending", "sent", "failed"]);
export type AssignmentEmailStatus = typeof AssignmentEmailStatusSchema.Type;

export const ResendScopeSchema = Schema.Literals(["all", "unopened"]);
export type ResendScope = typeof ResendScopeSchema.Type;

export const ParticipantAssignmentSchema = Schema.Struct({
  recipientId: Schema.String,
  recipientName: Schema.String,
  emailStatus: AssignmentEmailStatusSchema,
  lastEmailSentAt: Schema.NullOr(Schema.String),
  lastEmailError: Schema.NullOr(Schema.String),
  revealedAt: Schema.NullOr(Schema.String),
});
export type ParticipantAssignment = typeof ParticipantAssignmentSchema.Type;

export const AffectedGiverSummarySchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  wasRevealed: Schema.Boolean,
});
export type AffectedGiverSummary = typeof AffectedGiverSummarySchema.Type;

export const ParticipantSchema = Schema.Struct({
  id: Schema.String,
  listId: Schema.String,
  name: Schema.String,
  email: Schema.String,
  giftHint: Schema.NullOr(Schema.String),
  assignment: Schema.NullOr(ParticipantAssignmentSchema),
  createdAt: Schema.String,
  updatedAt: Schema.String,
});
export type Participant = typeof ParticipantSchema.Type;

export const SecretSantaListSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  exchangeDate: Schema.NullOr(Schema.String),
  budget: Schema.NullOr(Schema.String),
  description: Schema.NullOr(Schema.String),
  status: SecretSantaListStatusSchema,
  participants: Schema.Array(ParticipantSchema),
  createdAt: Schema.String,
  updatedAt: Schema.String,
});
export type SecretSantaList = typeof SecretSantaListSchema.Type;

export const RevealDataSchema = Schema.Struct({
  listName: Schema.String,
  exchangeDate: Schema.NullOr(Schema.String),
  budget: Schema.NullOr(Schema.String),
  description: Schema.NullOr(Schema.String),
  giverName: Schema.String,
  revealed: Schema.Boolean,
  revealedAt: Schema.NullOr(Schema.String),
  recipientName: Schema.NullOr(Schema.String),
  recipientGiftHint: Schema.NullOr(Schema.String),
});
export type RevealData = typeof RevealDataSchema.Type;

type RawClient = SecretSantaApiClient;

type OpError<K extends Exclude<keyof RawClient, "httpClient">> = MapOpenApiError<
  Effect.Error<ReturnType<RawClient[K]>>
>;

function wrapApiEffect<A, E>(
  effect: Effect.Effect<A, E>,
  operationPath: string,
  unauthorizedHandler: UnauthorizedHandlerShape,
): Effect.Effect<A, MapOpenApiError<E>> {
  return effect.pipe(
    Effect.catch((rawError) =>
      Effect.flatMap(normalizeClientFailure(rawError, operationPath), (normalized) => {
        const soundError: AnyApiError = HttpClientError.isHttpClientError(rawError)
          ? clampUndeclaredStatusError(normalized)
          : normalized;
        const mapped = soundError as MapOpenApiError<E>;
        const reportStep = reportDomainOrDefectError(soundError, { operation: operationPath });
        if (normalized._tag === "UnauthorizedError") {
          return reportStep.pipe(
            Effect.flatMap(() => unauthorizedHandler.onUnauthorized(normalized)),
            Effect.flatMap(() => Effect.fail(mapped)),
          );
        }
        return Effect.flatMap(reportStep, () => Effect.fail(mapped));
      }),
    ),
  );
}

export interface ApiClientShape {
  readonly getRoot: <Config extends OperationConfig | undefined = undefined>(options?: {
    readonly config?: Config;
  }) => Effect.Effect<WithOptionalResponse<GetRoot200, Config>, OpError<"getRoot">>;
  readonly getHealth: <Config extends OperationConfig | undefined = undefined>(options?: {
    readonly config?: Config;
  }) => Effect.Effect<WithOptionalResponse<GetHealth200, Config>, OpError<"getHealth">>;
  readonly getReady: <Config extends OperationConfig | undefined = undefined>(options?: {
    readonly config?: Config;
  }) => Effect.Effect<WithOptionalResponse<GetReady200, Config>, OpError<"getReady">>;
  readonly createList: <Config extends OperationConfig | undefined = undefined>(options: {
    readonly payload: typeof CreateListRequestJson.Encoded;
    readonly config?: Config;
  }) => Effect.Effect<WithOptionalResponse<CreateList201, Config>, OpError<"createList">>;
  readonly unlockList: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    options: {
      readonly payload: typeof UnlockListRequestJson.Encoded;
      readonly config?: Config;
    },
  ) => Effect.Effect<WithOptionalResponse<UnlockList200, Config>, OpError<"unlockList">>;
  readonly lockList: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    options?: { readonly config?: Config },
  ) => Effect.Effect<WithOptionalResponse<LockList200, Config>, OpError<"lockList">>;
  readonly getList: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    options?: { readonly config?: Config },
  ) => Effect.Effect<WithOptionalResponse<GetList200, Config>, OpError<"getList">>;
  readonly updateList: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    options: {
      readonly payload: typeof UpdateListRequestJson.Encoded;
      readonly config?: Config;
    },
  ) => Effect.Effect<WithOptionalResponse<UpdateList200, Config>, OpError<"updateList">>;
  readonly deleteList: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    options?: { readonly config?: Config },
  ) => Effect.Effect<WithOptionalResponse<void, Config>, OpError<"deleteList">>;
  readonly drawList: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    options?: { readonly config?: Config },
  ) => Effect.Effect<WithOptionalResponse<DrawList200, Config>, OpError<"drawList">>;
  readonly redrawList: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    options?: { readonly config?: Config },
  ) => Effect.Effect<WithOptionalResponse<RedrawList200, Config>, OpError<"redrawList">>;
  readonly resetList: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    options?: { readonly config?: Config },
  ) => Effect.Effect<WithOptionalResponse<ResetList200, Config>, OpError<"resetList">>;
  readonly resendListEmails: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    options: {
      readonly payload: typeof ResendListEmailsRequestJson.Encoded;
      readonly config?: Config;
    },
  ) => Effect.Effect<
    WithOptionalResponse<ResendListEmails200, Config>,
    OpError<"resendListEmails">
  >;
  readonly createParticipant: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    options: {
      readonly payload: typeof CreateParticipantRequestJson.Encoded;
      readonly config?: Config;
    },
  ) => Effect.Effect<
    WithOptionalResponse<CreateParticipant201, Config>,
    OpError<"createParticipant">
  >;
  readonly updateParticipant: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    participantId: string,
    options: {
      readonly payload: typeof UpdateParticipantRequestJson.Encoded;
      readonly config?: Config;
    },
  ) => Effect.Effect<
    WithOptionalResponse<UpdateParticipant200, Config>,
    OpError<"updateParticipant">
  >;
  readonly deleteParticipant: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    participantId: string,
    options?: { readonly config?: Config },
  ) => Effect.Effect<
    WithOptionalResponse<DeleteParticipant200, Config>,
    OpError<"deleteParticipant">
  >;
  readonly resendParticipantEmail: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    participantId: string,
    options?: { readonly config?: Config },
  ) => Effect.Effect<
    WithOptionalResponse<ResendParticipantEmail200, Config>,
    OpError<"resendParticipantEmail">
  >;
  readonly getParticipantRevealLink: <Config extends OperationConfig | undefined = undefined>(
    id: string,
    participantId: string,
    options?: { readonly config?: Config },
  ) => Effect.Effect<
    WithOptionalResponse<GetParticipantRevealLink200, Config>,
    OpError<"getParticipantRevealLink">
  >;
  readonly getReveal: <Config extends OperationConfig | undefined = undefined>(
    token: string,
    options?: { readonly config?: Config },
  ) => Effect.Effect<WithOptionalResponse<GetReveal200, Config>, OpError<"getReveal">>;
  readonly unwrapReveal: <Config extends OperationConfig | undefined = undefined>(
    token: string,
    options?: { readonly config?: Config },
  ) => Effect.Effect<WithOptionalResponse<UnwrapReveal200, Config>, OpError<"unwrapReveal">>;
}

function makeApiClient(
  raw: RawClient,
  unauthorizedHandler: UnauthorizedHandlerShape,
): ApiClientShape {
  return {
    getRoot: (options) =>
      wrapApiEffect(raw.getRoot(options), "GET /", unauthorizedHandler) as never,
    getHealth: (options) =>
      wrapApiEffect(raw.getHealth(options), "GET /health", unauthorizedHandler) as never,
    getReady: (options) =>
      wrapApiEffect(raw.getReady(options), "GET /ready", unauthorizedHandler) as never,
    createList: (options) =>
      wrapApiEffect(raw.createList(options), "POST /api/v1/lists", unauthorizedHandler) as never,
    unlockList: (id, options) =>
      wrapApiEffect(
        raw.unlockList(id, options),
        "POST /api/v1/lists/:id/unlock",
        unauthorizedHandler,
      ) as never,
    lockList: (id, options) =>
      wrapApiEffect(
        raw.lockList(id, options),
        "POST /api/v1/lists/:id/lock",
        unauthorizedHandler,
      ) as never,
    getList: (id, options) =>
      wrapApiEffect(
        raw.getList(id, options),
        "GET /api/v1/lists/:id",
        unauthorizedHandler,
      ) as never,
    updateList: (id, options) =>
      wrapApiEffect(
        raw.updateList(id, options),
        "PATCH /api/v1/lists/:id",
        unauthorizedHandler,
      ) as never,
    deleteList: (id, options) =>
      wrapApiEffect(
        raw.deleteList(id, options),
        "DELETE /api/v1/lists/:id",
        unauthorizedHandler,
      ) as never,
    drawList: (id, options) =>
      wrapApiEffect(
        raw.drawList(id, options),
        "POST /api/v1/lists/:id/draw",
        unauthorizedHandler,
      ) as never,
    redrawList: (id, options) =>
      wrapApiEffect(
        raw.redrawList(id, options),
        "POST /api/v1/lists/:id/redraw",
        unauthorizedHandler,
      ) as never,
    resetList: (id, options) =>
      wrapApiEffect(
        raw.resetList(id, options),
        "POST /api/v1/lists/:id/reset",
        unauthorizedHandler,
      ) as never,
    resendListEmails: (id, options) =>
      wrapApiEffect(
        raw.resendListEmails(id, options),
        "POST /api/v1/lists/:id/resend",
        unauthorizedHandler,
      ) as never,
    createParticipant: (id, options) =>
      wrapApiEffect(
        raw.createParticipant(id, options),
        "POST /api/v1/lists/:id/participants",
        unauthorizedHandler,
      ) as never,
    updateParticipant: (id, participantId, options) =>
      wrapApiEffect(
        raw.updateParticipant(id, participantId, options),
        "PATCH /api/v1/lists/:id/participants/:participantId",
        unauthorizedHandler,
      ) as never,
    deleteParticipant: (id, participantId, options) =>
      wrapApiEffect(
        raw.deleteParticipant(id, participantId, options),
        "DELETE /api/v1/lists/:id/participants/:participantId",
        unauthorizedHandler,
      ) as never,
    resendParticipantEmail: (id, participantId, options) =>
      wrapApiEffect(
        raw.resendParticipantEmail(id, participantId, options),
        "POST /api/v1/lists/:id/participants/:participantId/resend",
        unauthorizedHandler,
      ) as never,
    getParticipantRevealLink: (id, participantId, options) =>
      wrapApiEffect(
        raw.getParticipantRevealLink(id, participantId, options),
        "GET /api/v1/lists/:id/participants/:participantId/reveal-link",
        unauthorizedHandler,
      ) as never,
    getReveal: (token, options) =>
      wrapApiEffect(
        raw.getReveal(token, options),
        "GET /api/v1/reveal/:token",
        unauthorizedHandler,
      ) as never,
    unwrapReveal: (token, options) =>
      wrapApiEffect(
        raw.unwrapReveal(token, options),
        "POST /api/v1/reveal/:token/unwrap",
        unauthorizedHandler,
      ) as never,
  };
}

/**
 * Encapsulated OpenAPI `ApiClient` Effect `Service`.
 * - Wraps `@effect/openapi-generator`'s generated client without leaking raw `make(...)`
 * - Maps all failures through `normalizeClientFailure` preserving narrow `MapOpenApiError<E>` unions
 * - Invokes `UnauthorizedHandler` on `401` while letting `403` propagate untouched
 */
export class ApiClient extends Context.Service<ApiClient, ApiClientShape>()("@app/ApiClient") {
  static readonly layer: Layer.Layer<ApiClient, never, ApiHttpClient | UnauthorizedHandler> =
    Layer.effect(
      ApiClient,
      Effect.gen(function* () {
        const httpClient = yield* ApiHttpClient;
        const unauthorizedHandler = yield* UnauthorizedHandler;
        return makeApiClient(makeGeneratedClient(httpClient), unauthorizedHandler);
      }),
    );
}
