import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { type SecretSantaList, SecretSantaListSchema } from "#shared/api/client";
import { SchemaDecodeError } from "#shared/api/errors";
import { ApiHttpClient } from "#shared/api/http-client";
import {
  createResilientSseStream,
  type ResilientSseStreamOptions,
  type SseStreamItem,
} from "#shared/api/sse";
import { UnauthorizedHandler } from "#shared/api/unauthorized-handler";
import { reportDomainOrDefectError } from "#shared/observability/error-reporting";

const InitEventDataSchema = Schema.Struct({
  v: Schema.Literal(1),
  list: SecretSantaListSchema,
});

const DeliveryUpdatedEventDataSchema = Schema.Struct({
  v: Schema.Literal(1),
  listId: Schema.String,
  participantId: Schema.String,
  deliveryVersion: Schema.Number,
  emailStatus: Schema.Literals(["sent", "failed"]),
  lastEmailSentAt: Schema.NullOr(Schema.String),
  lastEmailError: Schema.NullOr(Schema.String),
});

const ParticipantRevealedEventDataSchema = Schema.Struct({
  v: Schema.Literal(1),
  listId: Schema.String,
  participantId: Schema.String,
  revealedAt: Schema.String,
});

const ListUpdatedEventDataSchema = Schema.Struct({
  v: Schema.Literal(1),
  listId: Schema.String,
  reason: Schema.String,
});

export type ListLiveEvent =
  | { readonly _tag: "Connecting"; readonly attempt: number }
  | { readonly _tag: "Connected"; readonly list: SecretSantaList }
  | {
      readonly _tag: "DeliveryUpdated";
      readonly listId: string;
      readonly participantId: string;
      readonly emailStatus: "sent" | "failed";
      readonly lastEmailSentAt: string | null;
      readonly lastEmailError: string | null;
    }
  | {
      readonly _tag: "ParticipantRevealed";
      readonly listId: string;
      readonly participantId: string;
      readonly revealedAt: string;
    }
  | {
      readonly _tag: "ListUpdated";
      readonly listId: string;
      readonly reason: string;
    }
  | { readonly _tag: "Reconnecting"; readonly attempt: number }
  | { readonly _tag: "Offline" }
  | { readonly _tag: "Disconnected" }
  | { readonly _tag: "Locked" }
  | { readonly _tag: "NotFound" };

const decodeInit = Schema.decodeUnknownOption(InitEventDataSchema);
const decodeDeliveryUpdated = Schema.decodeUnknownOption(DeliveryUpdatedEventDataSchema);
const decodeParticipantRevealed = Schema.decodeUnknownOption(ParticipantRevealedEventDataSchema);
const decodeListUpdated = Schema.decodeUnknownOption(ListUpdatedEventDataSchema);

function parseJsonSafe(raw: string): Option.Option<unknown> {
  try {
    return Option.some(JSON.parse(raw) as unknown);
  } catch {
    return Option.none();
  }
}

export type DecodedListLiveSseResult =
  | { readonly _tag: "Emit"; readonly event: ListLiveEvent }
  | { readonly _tag: "Ignore" }
  | { readonly _tag: "Malformed"; readonly eventName: string; readonly reason: string };

export function decodeListLiveSseItem(item: SseStreamItem): DecodedListLiveSseResult {
  switch (item._tag) {
    case "Connecting":
      return { _tag: "Emit", event: { _tag: "Connecting", attempt: item.attempt } };
    case "Reconnecting":
      return { _tag: "Emit", event: { _tag: "Reconnecting", attempt: item.attempt } };
    case "Offline":
      return { _tag: "Emit", event: { _tag: "Offline" } };
    case "FatalError":
      if (item.error._tag === "UnauthorizedError") {
        return { _tag: "Emit", event: { _tag: "Locked" } };
      }
      if (item.error._tag === "NotFoundError") {
        return { _tag: "Emit", event: { _tag: "NotFound" } };
      }
      return { _tag: "Emit", event: { _tag: "Disconnected" } };
    case "Event": {
      const eventName = item.event.event;
      if (eventName === "ping") {
        return { _tag: "Ignore" };
      }
      if (
        eventName !== "init" &&
        eventName !== "delivery_updated" &&
        eventName !== "participant_revealed" &&
        eventName !== "list_updated"
      ) {
        return { _tag: "Ignore" };
      }

      const parsed = parseJsonSafe(item.event.data);
      if (Option.isNone(parsed)) {
        return { _tag: "Malformed", eventName, reason: "Invalid JSON payload" };
      }

      if (eventName === "init") {
        const decoded = decodeInit(parsed.value);
        return Option.isSome(decoded)
          ? { _tag: "Emit", event: { _tag: "Connected", list: decoded.value.list } }
          : { _tag: "Malformed", eventName, reason: "Schema mismatch on init payload" };
      }
      if (eventName === "delivery_updated") {
        const decoded = decodeDeliveryUpdated(parsed.value);
        return Option.isSome(decoded)
          ? {
              _tag: "Emit",
              event: {
                _tag: "DeliveryUpdated",
                listId: decoded.value.listId,
                participantId: decoded.value.participantId,
                emailStatus: decoded.value.emailStatus,
                lastEmailSentAt: decoded.value.lastEmailSentAt,
                lastEmailError: decoded.value.lastEmailError,
              },
            }
          : { _tag: "Malformed", eventName, reason: "Schema mismatch on delivery_updated payload" };
      }
      if (eventName === "participant_revealed") {
        const decoded = decodeParticipantRevealed(parsed.value);
        return Option.isSome(decoded)
          ? {
              _tag: "Emit",
              event: {
                _tag: "ParticipantRevealed",
                listId: decoded.value.listId,
                participantId: decoded.value.participantId,
                revealedAt: decoded.value.revealedAt,
              },
            }
          : {
              _tag: "Malformed",
              eventName,
              reason: "Schema mismatch on participant_revealed payload",
            };
      }
      const decoded = decodeListUpdated(parsed.value);
      return Option.isSome(decoded)
        ? {
            _tag: "Emit",
            event: {
              _tag: "ListUpdated",
              listId: decoded.value.listId,
              reason: decoded.value.reason,
            },
          }
        : { _tag: "Malformed", eventName, reason: "Schema mismatch on list_updated payload" };
    }
  }
}

export interface ListLiveStreamShape {
  readonly subscribe: (listId: string) => Stream.Stream<ListLiveEvent>;
}

export class ListLiveStream extends Context.Service<ListLiveStream, ListLiveStreamShape>()(
  "@app/ListLiveStream",
) {
  static readonly layerNoop: Layer.Layer<ListLiveStream> = Layer.succeed(ListLiveStream, {
    subscribe: () => Stream.never,
  });

  static readonly layerFrom = (
    subscribe: ListLiveStreamShape["subscribe"],
  ): Layer.Layer<ListLiveStream> => Layer.succeed(ListLiveStream, { subscribe });

  static readonly layerWithOptions = (
    options?: Pick<ResilientSseStreamOptions, "heartbeatTimeout" | "jitter" | "connectivity">,
  ): Layer.Layer<ListLiveStream, never, ApiHttpClient | UnauthorizedHandler> =>
    Layer.effect(
      ListLiveStream,
      Effect.gen(function* () {
        const httpClient = yield* ApiHttpClient;
        const unauthorizedHandler = yield* UnauthorizedHandler;
        const depsLayer = Layer.mergeAll(
          Layer.succeed(ApiHttpClient, httpClient),
          Layer.succeed(UnauthorizedHandler, unauthorizedHandler),
        );

        return {
          subscribe: (listId: string) =>
            createResilientSseStream({
              path: `/api/v1/lists/${encodeURIComponent(listId)}/live`,
              ...options,
            }).pipe(
              Stream.flatMap((item) => {
                const decoded = decodeListLiveSseItem(item);
                if (decoded._tag === "Emit") {
                  return Stream.succeed(decoded.event);
                }
                if (decoded._tag === "Malformed") {
                  return Stream.fromEffect(
                    reportDomainOrDefectError(
                      new SchemaDecodeError({
                        path: `/api/v1/lists/${listId}/live`,
                        cause: new Error(
                          `Malformed SSE ${decoded.eventName} frame: ${decoded.reason}`,
                        ),
                      }),
                      { operation: `SSE /api/v1/lists/:id/live (${decoded.eventName})` },
                    ),
                  ).pipe(Stream.flatMap(() => Stream.empty));
                }
                return Stream.empty;
              }),
              Stream.provide(depsLayer),
            ),
        };
      }),
    );

  static readonly live: Layer.Layer<ListLiveStream, never, ApiHttpClient | UnauthorizedHandler> =
    ListLiveStream.layerWithOptions();
}
