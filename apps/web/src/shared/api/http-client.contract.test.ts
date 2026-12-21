import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { ApiClient } from "#shared/api/client";
import { type UnauthorizedError, UnknownError } from "#shared/api/errors";
import { ApiHttpClient } from "#shared/api/http-client";
import { UnauthorizedHandler } from "#shared/api/unauthorized-handler";
import { ClientConfig } from "#shared/config/client";
import { makeAppTestLayer } from "#test/fakes/app-layer";
import { jsonResponse, TestHttpRecorder } from "#test/fakes/http";

const W3C_TRACEPARENT_PATTERN = /^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$/;

interface CapturedFetchCall {
  readonly url: string;
  readonly method: string | undefined;
  readonly credentials: RequestCredentials | undefined;
  readonly headers: Headers;
}

describe("FetchHttpClient + ApiHttpClient wire-level contract (scoped FetchHttpClient.Fetch)", () => {
  it.effect(
    "sends credentials: include, X-Request-Id, W3C traceparent (zero b3), resolves baseUrl, and triggers UnauthorizedHandler on 401",
    () =>
      Effect.gen(function* () {
        const calls: Array<CapturedFetchCall> = [];
        const unauthorizedRef = yield* Ref.make<ReadonlyArray<UnauthorizedError>>([]);

        const scopedFetch: typeof globalThis.fetch = async (input, init) => {
          const url =
            typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
          const headers = new Headers(init?.headers);
          calls.push({
            url,
            method: init?.method,
            credentials: init?.credentials,
            headers,
          });

          if (url.endsWith("/")) {
            return new Response(
              JSON.stringify({
                error: {
                  code: "LIST_LOCKED",
                  message: "List locked",
                  requestId: "req-wire-401",
                },
              }),
              { status: 401, headers: { "content-type": "application/json" } },
            );
          }

          return new Response(
            JSON.stringify({ status: "ok", timestamp: "2026-12-20T00:00:00.000Z" }),
            {
              status: 200,
              headers: { "content-type": "application/json" },
            },
          );
        };

        const configLayer = ClientConfig.layerFromRecord({
          VITE_API_URL: "http://api.local:9999///",
        }).pipe(Layer.orDie);

        const fetchLayer = Layer.succeed(FetchHttpClient.Fetch, scopedFetch);
        const apiHttpLayer = ApiHttpClient.layerBrowser.pipe(Layer.provide(configLayer));
        const unauthorizedLayer = UnauthorizedHandler.layer((err) =>
          Ref.update(unauthorizedRef, (prev) => [...prev, err]),
        );
        const apiClientLayer = ApiClient.layer.pipe(
          Layer.provide(apiHttpLayer),
          Layer.provide(unauthorizedLayer),
        );

        const fullLayer = Layer.mergeAll(apiHttpLayer, apiClientLayer, fetchLayer);

        yield* Effect.gen(function* () {
          const api = yield* ApiClient;
          const http = yield* ApiHttpClient;

          const health = yield* api.getHealth();
          expect(health.status).toBe("ok");

          yield* http.execute(
            HttpClientRequest.get("https://absolute.example.test/health").pipe(
              HttpClientRequest.setHeader("X-Request-Id", "req-explicit-wire"),
              HttpClientRequest.setHeader(
                "b3",
                "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-1",
              ),
            ),
          );

          yield* Effect.flip(api.getRoot());
        }).pipe(Effect.provide(fullLayer));

        expect(calls).toHaveLength(3);

        expect(calls[0]?.url).toBe("http://api.local:9999/health");
        expect(calls[0]?.credentials).toBe("include");
        expect(calls[0]?.headers.get("x-request-id")).toMatch(/^req_/);
        expect(calls[0]?.headers.get("traceparent")).toMatch(W3C_TRACEPARENT_PATTERN);
        expect(calls[0]?.headers.get("b3")).toBeNull();

        expect(calls[1]?.url).toBe("https://absolute.example.test/health");
        expect(calls[1]?.headers.get("x-request-id")).toBe("req-explicit-wire");
        expect(calls[1]?.headers.get("b3")).toBeNull();

        const unauthorizedEvents = yield* Ref.get(unauthorizedRef);
        expect(unauthorizedEvents).toHaveLength(1);
        expect(unauthorizedEvents[0]?.requestId).toBe("req-wire-401");
      }),
  );

  it.effect(
    "makeAppTestLayer plugs fail-closed TestHttpClient underneath real ApiHttpClient middleware and ApiClient",
    () =>
      Effect.gen(function* () {
        const testLayer = makeAppTestLayer({
          clientEnv: { VITE_API_URL: "http://test-api.local/" },
          httpRoutes: {
            "GET /health": () =>
              jsonResponse({ status: "ok", timestamp: "2026-12-20T00:00:00.000Z" }),
          },
        });

        yield* Effect.gen(function* () {
          const api = yield* ApiClient;
          const recorder = yield* TestHttpRecorder;

          const health = yield* api.getHealth();
          expect(health.status).toBe("ok");

          const unhandled = yield* Effect.flip(api.getRoot());
          expect(unhandled).toBeInstanceOf(UnknownError);

          const recorded = yield* recorder.recorded();
          expect(recorded).toHaveLength(2);
          expect(recorded[0]?.url).toBe("http://test-api.local/health");
          expect(recorded[0]?.headers["x-request-id"]).toMatch(/^req_/);
          expect(recorded[0]?.headers.traceparent).toMatch(W3C_TRACEPARENT_PATTERN);
          expect(recorded[0]?.headers.b3).toBeUndefined();
        }).pipe(Effect.provide(testLayer));
      }),
  );
});
