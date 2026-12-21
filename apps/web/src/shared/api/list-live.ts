import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { type SecretSantaList, SecretSantaListSchema } from "#shared/api/client";
import { ApiHttpClient } from "#shared/api/http-client";
import {
  createResilientSseStream,
  type ResilientSseStreamOptions,
  type SseStreamItem,
} from "#shared/api/sse";
import { UnauthorizedHandler } from "#shared/api/unauthorized-handler";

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

export function decodeListLiveSseItem(item: SseStreamItem): Option.Option<ListLiveEvent> {
  switch (item._tag) {
    case "Connecting":
      return Option.some({ _tag: "Connecting", attempt: item.attempt });
    case "Reconnecting":
      return Option.some({ _tag: "Reconnecting", attempt: item.attempt });
    case "Offline":
      return Option.some({ _tag: "Offline" });
    case "FatalError":
      if (item.error._tag === "UnauthorizedError") {
        return Option.some({ _tag: "Locked" });
      }
      if (item.error._tag === "NotFoundError") {
        return Option.some({ _tag: "NotFound" });
      }
      return Option.none();
    case "Event": {
      const eventName = item.event.event;
      if (eventName === "ping") {
        return Option.none();
      }
      const parsed = parseJsonSafe(item.event.data);
      if (Option.isNone(parsed)) {
        return Option.none();
      }

      if (eventName === "init") {
        return Option.map(decodeInit(parsed.value), ({ list }) => ({
          _tag: "Connected" as const,
          list,
        }));
      }
      if (eventName === "delivery_updated") {
        return Option.map(decodeDeliveryUpdated(parsed.value), (payload) => ({
          _tag: "DeliveryUpdated" as const,
          listId: payload.listId,
          participantId: payload.participantId,
          emailStatus: payload.emailStatus,
          lastEmailSentAt: payload.lastEmailSentAt,
          lastEmailError: payload.lastEmailError,
        }));
      }
      if (eventName === "participant_revealed") {
        return Option.map(decodeParticipantRevealed(parsed.value), (payload) => ({
          _tag: "ParticipantRevealed" as const,
          listId: payload.listId,
          participantId: payload.participantId,
          revealedAt: payload.revealedAt,
        }));
      }
      if (eventName === "list_updated") {
        return Option.map(decodeListUpdated(parsed.value), (payload) => ({
          _tag: "ListUpdated" as const,
          listId: payload.listId,
          reason: payload.reason,
        }));
      }
      return Option.none();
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
                return Option.isSome(decoded) ? Stream.succeed(decoded.value) : Stream.empty;
              }),
              Stream.provide(depsLayer),
            ),
        };
      }),
    );

  static readonly live: Layer.Layer<ListLiveStream, never, ApiHttpClient | UnauthorizedHandler> =
    ListLiveStream.layerWithOptions();
}
