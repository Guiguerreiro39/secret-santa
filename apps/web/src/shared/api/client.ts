import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as HttpClientError from "effect/http/HttpClientError";
import * as Layer from "effect/Layer";
import { reportDomainOrDefectError } from "#shared/observability/error-reporting";
import {
  type AnyApiError,
  clampUndeclaredStatusError,
  type MapOpenApiError,
  normalizeClientFailure,
} from "./errors.ts";
import {
  type GetHealth200,
  type GetReady200,
  type GetRoot200,
  make as makeGeneratedClient,
  type OperationConfig,
  type SecretSantaApiClient,
  type WithOptionalResponse,
} from "./generated/client.ts";
import { ApiHttpClient } from "./http-client.ts";
import { UnauthorizedHandler, type UnauthorizedHandlerShape } from "./unauthorized-handler.ts";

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
