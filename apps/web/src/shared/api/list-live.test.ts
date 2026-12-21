import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";
import type { SecretSantaList } from "#shared/api/client";
import { ApiHttpClient } from "#shared/api/http-client";
import { type ListLiveEvent, ListLiveStream } from "#shared/api/list-live";
import { UnauthorizedHandler } from "#shared/api/unauthorized-handler";
import { ClientConfig } from "#shared/config/client";
import { jsonResponse, makeTestHttpClient } from "#test/fakes/http";
import { makeTestSseStream } from "#test/fakes/sse";

const SAMPLE_LIST: SecretSantaList = {
  id: "list-live-1",
  name: "Live North Pole Swap",
  exchangeDate: "2026-12-24",
  budget: "$40",
  description: null,
  status: "drawn",
  participants: [],
  createdAt: "2026-12-20T00:00:00.000Z",
  updatedAt: "2026-12-20T00:00:00.000Z",
};

function makeLiveLayer(testHttp: ReturnType<typeof makeTestHttpClient>) {
  const configLayer = ClientConfig.layerFromRecord({ VITE_API_URL: "" }).pipe(Layer.orDie);
  const apiHttpLayer = ApiHttpClient.layerClient.pipe(
    Layer.provide(testHttp.httpClientLayer),
    Layer.provide(configLayer),
  );
  const unauthorizedLayer = UnauthorizedHandler.live;
  return ListLiveStream.layerWithOptions({ jitter: false }).pipe(
    Layer.provide(apiHttpLayer),
    Layer.provide(unauthorizedLayer),
  );
}

describe("ListLiveStream", () => {
  it.effect(
    "decodes init, delivery_updated, participant_revealed, and list_updated while ignoring pings and malformed frames, and closes stream cleanly on interruption",
    () =>
      Effect.gen(function* () {
        const sse = yield* makeTestSseStream();
        const testHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-live-1/live": (ctx) => sse.responseFor(ctx.request),
        });

        const collected = yield* Queue.unbounded<ListLiveEvent>();
        const fiber = yield* Effect.gen(function* () {
          const live = yield* ListLiveStream;
          yield* Stream.runForEach(live.subscribe("list-live-1"), (event) =>
            Effect.asVoid(Queue.offer(collected, event)),
          );
        }).pipe(Effect.provide(makeLiveLayer(testHttp)), Effect.forkScoped);

        yield* sse.pushEvent("init", { v: 1, list: SAMPLE_LIST }, { retry: 3000 });
        yield* sse.pushEvent("ping", { timestamp: 1700000000000 });
        yield* sse.pushRaw("event: delivery_updated\ndata: not-valid-json\n\n");
        yield* sse.pushEvent("delivery_updated", {
          v: 1,
          listId: "list-live-1",
          participantId: "p-1",
          deliveryVersion: 2,
          emailStatus: "sent",
          lastEmailSentAt: "2026-12-20T12:00:00.000Z",
          lastEmailError: null,
        });
        yield* sse.pushEvent("participant_revealed", {
          v: 1,
          listId: "list-live-1",
          participantId: "p-1",
          revealedAt: "2026-12-20T12:05:00.000Z",
        });
        yield* sse.pushEvent("list_updated", {
          v: 1,
          listId: "list-live-1",
          reason: "cycle_splice",
        });

        expect((yield* Queue.take(collected))._tag).toBe("Connecting");
        const connected = yield* Queue.take(collected);
        expect(connected._tag).toBe("Connected");
        if (connected._tag === "Connected") {
          expect(connected.list.id).toBe("list-live-1");
        }

        const delivery = yield* Queue.take(collected);
        expect(delivery).toEqual({
          _tag: "DeliveryUpdated",
          listId: "list-live-1",
          participantId: "p-1",
          emailStatus: "sent",
          lastEmailSentAt: "2026-12-20T12:00:00.000Z",
          lastEmailError: null,
        });

        const revealed = yield* Queue.take(collected);
        expect(revealed).toEqual({
          _tag: "ParticipantRevealed",
          listId: "list-live-1",
          participantId: "p-1",
          revealedAt: "2026-12-20T12:05:00.000Z",
        });

        const updated = yield* Queue.take(collected);
        expect(updated).toEqual({
          _tag: "ListUpdated",
          listId: "list-live-1",
          reason: "cycle_splice",
        });

        yield* Fiber.interrupt(fiber);
        expect(yield* sse.isClosed()).toBe(true);
      }).pipe(Effect.scoped),
  );

  it.effect("maps 401 to Locked and 404 to NotFound and halts immediately", () =>
    Effect.gen(function* () {
      const http401 = makeTestHttpClient({
        "GET /api/v1/lists/locked-list/live": () =>
          jsonResponse(
            { error: { code: "LIST_LOCKED", message: "Locked", requestId: "req-401" } },
            { status: 401 },
          ),
      });

      const events401 = yield* Effect.gen(function* () {
        const live = yield* ListLiveStream;
        return yield* Stream.runCollect(live.subscribe("locked-list"));
      }).pipe(Effect.provide(makeLiveLayer(http401)));

      expect(events401.some((e) => e._tag === "Locked")).toBe(true);

      const http404 = makeTestHttpClient({
        "GET /api/v1/lists/missing-list/live": () =>
          jsonResponse(
            { error: { code: "NOT_FOUND", message: "Missing", requestId: "req-404" } },
            { status: 404 },
          ),
      });

      const events404 = yield* Effect.gen(function* () {
        const live = yield* ListLiveStream;
        return yield* Stream.runCollect(live.subscribe("missing-list"));
      }).pipe(Effect.provide(makeLiveLayer(http404)));

      expect(events404.some((e) => e._tag === "NotFound")).toBe(true);
    }),
  );
});
