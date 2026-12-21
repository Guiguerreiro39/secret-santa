import { describe, expect, expectTypeOf, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Match from "effect/Match";
import * as Ref from "effect/Ref";
import { ApiClient } from "#shared/api/client";
import {
  type BadRequestError,
  ConflictError,
  type InternalServerError,
  type NotFoundError,
  type RateLimitedError,
  SchemaDecodeError,
  ServiceUnavailableError,
  type UnauthorizedError,
  type UnknownError,
  type ValidationError,
} from "#shared/api/errors";
import { ApiHttpClient } from "#shared/api/http-client";
import { UnauthorizedHandler } from "#shared/api/unauthorized-handler";
import { ClientConfig } from "#shared/config/client";
import { jsonResponse, makeTestHttpClient, transportError } from "#test/fakes/http";
import { makeTestErrorReporter } from "#test/fakes/observability";

function makeClientTestLayer(
  routes: Parameters<typeof makeTestHttpClient>[0],
  unauthorizedHandlerLayer: Layer.Layer<UnauthorizedHandler> = UnauthorizedHandler.layerNoop,
) {
  const fake = makeTestHttpClient(routes);
  const apiHttpLayer = ApiHttpClient.layerClient.pipe(
    Layer.provide(fake.httpClientLayer),
    Layer.provide(ClientConfig.layerFromRecord({ VITE_API_URL: "" })),
  );
  const apiClientLayer = ApiClient.layer.pipe(
    Layer.provide(apiHttpLayer),
    Layer.provide(unauthorizedHandlerLayer),
  );
  return { fake, layer: apiClientLayer };
}

describe("shared/api/client", () => {
  it.effect("exposes encapsulated OpenAPI system operations without leaking raw httpClient", () =>
    Effect.gen(function* () {
      const { layer } = makeClientTestLayer({
        "GET /": () => jsonResponse({ name: "Secret Santa API", status: "ok" }),
        "GET /health": () => jsonResponse({ status: "ok", timestamp: "2026-12-20T00:00:00.000Z" }),
      });

      yield* Effect.gen(function* () {
        const api = yield* ApiClient;
        expect("httpClient" in api).toBe(false);

        const root = yield* api.getRoot();
        expect(root.name).toBe("Secret Santa API");

        const health = yield* api.getHealth();
        expect(health.status).toBe("ok");
      }).pipe(Effect.provide(layer));
    }),
  );

  it.effect(
    "preserves GET /ready 503 checks payload, SchemaDecodeError, and UnauthorizedHandler 401 trigger",
    () =>
      Effect.gen(function* () {
        const unauthorizedEvents = yield* Ref.make<ReadonlyArray<UnauthorizedError>>([]);
        const handlerLayer = UnauthorizedHandler.layer((err) =>
          Ref.update(unauthorizedEvents, (prev) => [...prev, err]),
        );

        const readyUnhealthy = {
          status: "unhealthy",
          timestamp: "2026-12-20T00:00:00.000Z",
          checks: {
            db: { status: "error", message: "timeout" },
            redis: { status: "ok", latencyMs: 2 },
          },
        };

        const { layer } = makeClientTestLayer(
          {
            "GET /ready": () => jsonResponse(readyUnhealthy, { status: 503 }),
            "GET /health": () => jsonResponse({ invalidShape: true }, { status: 200 }),
            "GET /": () =>
              jsonResponse(
                {
                  error: {
                    code: "UNAUTHORIZED",
                    message: "Locked",
                    requestId: "req-401-root",
                  },
                },
                { status: 401 },
              ),
          },
          handlerLayer,
        );

        yield* Effect.gen(function* () {
          const api = yield* ApiClient;

          const readyErr = yield* Effect.flip(api.getReady());
          expect(readyErr).toBeInstanceOf(ServiceUnavailableError);
          if (readyErr._tag === "ServiceUnavailableError") {
            expect(readyErr.data).toEqual(readyUnhealthy);
          }

          const decodeErr = yield* Effect.flip(api.getHealth());
          expect(decodeErr).toBeInstanceOf(SchemaDecodeError);

          yield* Effect.flip(api.getRoot());
        }).pipe(Effect.provide(layer));

        const events = yield* Ref.get(unauthorizedEvents);
        expect(events).toHaveLength(1);
        expect(events[0]?.requestId).toBe("req-401-root");
      }),
  );

  it("preserves narrow per-endpoint error unions at compile time via MapOpenApiError", () => {
    type Api = typeof ApiClient.Service;
    type GetReadyError = Effect.Error<ReturnType<Api["getReady"]>>;
    type CreateParticipantError = Effect.Error<ReturnType<Api["createParticipant"]>>;

    expectTypeOf<GetReadyError>().toEqualTypeOf<
      | RateLimitedError
      | InternalServerError
      | ServiceUnavailableError
      | SchemaDecodeError
      | UnknownError
    >();

    expectTypeOf<CreateParticipantError>().toEqualTypeOf<
      | BadRequestError
      | UnauthorizedError
      | NotFoundError
      | ConflictError
      | ValidationError
      | RateLimitedError
      | InternalServerError
      | ServiceUnavailableError
      | SchemaDecodeError
      | UnknownError
    >();

    type GetRevealError = Effect.Error<ReturnType<Api["getReveal"]>>;
    type UnwrapRevealError = Effect.Error<ReturnType<Api["unwrapReveal"]>>;

    expectTypeOf<GetRevealError>().toEqualTypeOf<
      | NotFoundError
      | ValidationError
      | RateLimitedError
      | InternalServerError
      | ServiceUnavailableError
      | SchemaDecodeError
      | UnknownError
    >();

    expectTypeOf<UnwrapRevealError>().toEqualTypeOf<
      | NotFoundError
      | ValidationError
      | RateLimitedError
      | InternalServerError
      | ServiceUnavailableError
      | SchemaDecodeError
      | UnknownError
    >();
  });

  it.effect("maps 409 DUPLICATE_EMAIL from createParticipant to ConflictError", () =>
    Effect.gen(function* () {
      const { layer } = makeClientTestLayer({
        "POST /api/v1/lists/list-1/participants": () =>
          jsonResponse(
            {
              error: {
                code: "DUPLICATE_EMAIL",
                message:
                  "A Participant with this email address is already on this Secret Santa List.",
                requestId: "req-dup",
              },
            },
            { status: 409 },
          ),
      });

      yield* Effect.gen(function* () {
        const api = yield* ApiClient;
        const err = yield* Effect.flip(
          api.createParticipant("list-1", {
            payload: { name: "Clara", email: "clara@example.com", giftHint: null },
          }),
        );
        expect(err).toBeInstanceOf(ConflictError);
        if (err._tag === "ConflictError") {
          expect(err.code).toBe("DUPLICATE_EMAIL");
        }
      }).pipe(Effect.provide(layer));
    }),
  );

  it.effect(
    "handles runtime 503, 429, and undeclared HTTP statuses soundly in exhaustive Match.valueTags",
    () =>
      Effect.gen(function* () {
        let callCount = 0;
        const { layer } = makeClientTestLayer({
          "GET /health": () => {
            callCount += 1;
            if (callCount === 1) {
              return jsonResponse(
                { error: { code: "SERVICE_UNAVAILABLE", message: "DB down", requestId: "r-503" } },
                { status: 503 },
              );
            }
            if (callCount === 2) {
              return jsonResponse(
                {
                  error: { code: "RATE_LIMIT_EXCEEDED", message: "Slow down", requestId: "r-429" },
                },
                { status: 429 },
              );
            }
            return jsonResponse(
              { error: { code: "NOT_FOUND", message: "Proxy 404", requestId: "r-404" } },
              { status: 404 },
            );
          },
        });

        const runAndMatch = Effect.gen(function* () {
          const api = yield* ApiClient;
          return yield* api.getHealth().pipe(
            Effect.catch((err) =>
              Effect.sync(() =>
                Match.valueTags(err, {
                  RateLimitedError: () => "429",
                  InternalServerError: () => "500",
                  ServiceUnavailableError: () => "503",
                  SchemaDecodeError: () => "decode",
                  UnknownError: (e) => `unknown:${e.status ?? "net"}`,
                }),
              ),
            ),
          );
        });

        const results = yield* Effect.all([runAndMatch, runAndMatch, runAndMatch]).pipe(
          Effect.provide(layer),
        );
        expect(results).toEqual(["503", "429", "unknown:404"]);
      }),
  );

  it.effect("reports 5xx, transport, and decode defects to ErrorReporter", () =>
    Effect.gen(function* () {
      const reporter = makeTestErrorReporter({ mergeWithExisting: false });
      const { layer } = makeClientTestLayer({
        "GET /": () =>
          jsonResponse(
            { error: { code: "INTERNAL_SERVER_ERROR", message: "DB crash", requestId: "r-500" } },
            { status: 500 },
          ),
        "GET /ready": ({ request }) => transportError(request, "socket hang up"),
        "GET /health": () => jsonResponse({ invalidShape: true }, { status: 200 }),
      });

      yield* Effect.gen(function* () {
        const api = yield* ApiClient;
        yield* Effect.flip(api.getRoot());
        yield* Effect.flip(api.getReady());
        yield* Effect.flip(api.getHealth());
      }).pipe(Effect.provide(Layer.mergeAll(layer, reporter.layer)));

      expect(reporter.reports()).toHaveLength(3);
    }),
  );
});
