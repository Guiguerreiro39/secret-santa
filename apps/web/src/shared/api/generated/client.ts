import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import type { SchemaError } from "effect/Schema"
import * as Schema from "effect/Schema"
import type * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

export type GetRoot200 = { readonly "name": string, readonly "status": "ok" } & { readonly [x: string]: Schema.Json }

export const GetRoot200 = Schema.StructWithRest(Schema.Struct({ "name": Schema.String, "status": Schema.Literal("ok") }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetHealth200 = { readonly "status": "ok", readonly "timestamp": string } & { readonly [x: string]: Schema.Json }

export const GetHealth200 = Schema.StructWithRest(Schema.Struct({ "status": Schema.Literal("ok"), "timestamp": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetReady200 = { readonly "status": "ok" | "degraded", readonly "timestamp": string, readonly "checks": { readonly "db": { readonly "status": "ok" | "error" | "skipped", readonly "latencyMs"?: number, readonly "message"?: string } & { readonly [x: string]: Schema.Json }, readonly "redis": { readonly "status": "ok" | "error" | "skipped", readonly "latencyMs"?: number, readonly "message"?: string } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetReady200 = Schema.StructWithRest(Schema.Struct({ "status": Schema.Literals(["ok", "degraded"]), "timestamp": Schema.String.annotate({ "format": "date-time" }), "checks": Schema.StructWithRest(Schema.Struct({ "db": Schema.StructWithRest(Schema.Struct({ "status": Schema.Literals(["ok", "error", "skipped"]), "latencyMs": Schema.optionalKey(Schema.Finite), "message": Schema.optionalKey(Schema.String) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), "redis": Schema.StructWithRest(Schema.Struct({ "status": Schema.Literals(["ok", "error", "skipped"]), "latencyMs": Schema.optionalKey(Schema.Finite), "message": Schema.optionalKey(Schema.String) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetReady503 = { readonly "status": "unhealthy", readonly "timestamp": string, readonly "checks": { readonly "db": { readonly "status": "ok" | "error" | "skipped", readonly "latencyMs"?: number, readonly "message"?: string } & { readonly [x: string]: Schema.Json }, readonly "redis": { readonly "status": "ok" | "error" | "skipped", readonly "latencyMs"?: number, readonly "message"?: string } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetReady503 = Schema.StructWithRest(Schema.Struct({ "status": Schema.Literal("unhealthy"), "timestamp": Schema.String.annotate({ "format": "date-time" }), "checks": Schema.StructWithRest(Schema.Struct({ "db": Schema.StructWithRest(Schema.Struct({ "status": Schema.Literals(["ok", "error", "skipped"]), "latencyMs": Schema.optionalKey(Schema.Finite), "message": Schema.optionalKey(Schema.String) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), "redis": Schema.StructWithRest(Schema.Struct({ "status": Schema.Literals(["ok", "error", "skipped"]), "latencyMs": Schema.optionalKey(Schema.Finite), "message": Schema.optionalKey(Schema.String) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export interface OperationConfig {
  /**
   * Whether or not the response should be included in the value returned from
   * an operation.
   *
   * If set to `true`, a tuple of `[A, HttpClientResponse]` will be returned,
   * where `A` is the success type of the operation.
   *
   * If set to `false`, only the success type of the operation will be returned.
   */
  readonly includeResponse?: boolean | undefined
}

/**
 * A utility type which optionally includes the response in the return result
 * of an operation based upon the value of the `includeResponse` configuration
 * option.
 */
export type WithOptionalResponse<A, Config extends OperationConfig | undefined> = Config extends {
  readonly includeResponse: true
} ? [A, HttpClientResponse.HttpClientResponse]
  : Config extends { readonly includeResponse?: false | undefined } | undefined ? A
  : A | [A, HttpClientResponse.HttpClientResponse]

export const make = <E, R>(
  httpClient: HttpClient.HttpClient.With<E, R>,
  options: {
    readonly transformClient?: ((client: HttpClient.HttpClient.With<E, R>) => Effect.Effect<HttpClient.HttpClient.With<E, R>>) | undefined
  } = {}
): SecretSantaApiClient<E, R> => {
  const unexpectedStatus = (response: HttpClientResponse.HttpClientResponse) =>
    Effect.flatMap(
      Effect.orElseSucceed(response.json, () => "Unexpected status code"),
      (description) =>
        Effect.fail(
          new HttpClientError.HttpClientError({
            reason: new HttpClientError.StatusCodeError({
              request: response.request,
              response,
              description: typeof description === "string" ? description : JSON.stringify(description),
            }),
          }),
        ),
    )
  const withResponse = <Config extends OperationConfig>(config: Config | undefined) => (
    f: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<any, any>,
  ): (request: HttpClientRequest.HttpClientRequest) => Effect.Effect<any, any, R> => {
    const withOptionalResponse = (
      config?.includeResponse
        ? (response: HttpClientResponse.HttpClientResponse) => Effect.map(f(response), (a) => [a, response])
        : (response: HttpClientResponse.HttpClientResponse) => f(response)
    ) as any
    return options?.transformClient
      ? (request) =>
          Effect.flatMap(
            Effect.flatMap(options.transformClient!(httpClient), (client) => client.execute(request)),
            withOptionalResponse
          )
      : (request) => Effect.flatMap(httpClient.execute(request), withOptionalResponse)
  }
  const decodeSuccess =
    <Schema extends Schema.Constraint>(schema: Schema) =>
    (response: HttpClientResponse.HttpClientResponse) =>
      HttpClientResponse.schemaBodyJson(schema)(response)
  const decodeError =
    <const Tag extends string, Schema extends Schema.Constraint>(tag: Tag, schema: Schema) =>
    (response: HttpClientResponse.HttpClientResponse) =>
      Effect.flatMap(
        HttpClientResponse.schemaBodyJson(schema)(response),
        (cause) => Effect.fail(SecretSantaApiClientError(tag, cause, response)),
      )
  return {
    httpClient,
    "getRoot": (options: Parameters<SecretSantaApiClient["getRoot"]>[0]) => HttpClientRequest.get("/").pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(GetRoot200),
      orElse: unexpectedStatus
    }))
    ),
    "getHealth": (options: Parameters<SecretSantaApiClient["getHealth"]>[0]) => HttpClientRequest.get("/health").pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(GetHealth200),
      orElse: unexpectedStatus
    }))
    ),
    "getReady": (options: Parameters<SecretSantaApiClient["getReady"]>[0]) => HttpClientRequest.get("/ready").pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(GetReady200),
      "503": decodeError("GetReady503", GetReady503),
      orElse: unexpectedStatus
    }))
    )
  }
}

export interface SecretSantaApiClient<E = HttpClientError.HttpClientError, R = never> {
  readonly httpClient: HttpClient.HttpClient.With<E, R>
  readonly "getRoot": {
    <Config extends OperationConfig | undefined = undefined>(options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<GetRoot200, Config>, E | HttpClientError.HttpClientError | SchemaError, R>;
    <Config extends OperationConfig | undefined = undefined>(options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<GetRoot200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError, R>;
  }
  readonly "getHealth": {
    <Config extends OperationConfig | undefined = undefined>(options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<GetHealth200, Config>, E | HttpClientError.HttpClientError | SchemaError, R>;
    <Config extends OperationConfig | undefined = undefined>(options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<GetHealth200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError, R>;
  }
  readonly "getReady": {
    <Config extends OperationConfig | undefined = undefined>(options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<GetReady200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"GetReady503", GetReady503>, R>;
    <Config extends OperationConfig | undefined = undefined>(options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<GetReady200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"GetReady503", GetReady503>, R>;
  }
}

export interface SecretSantaApiClientError<Tag extends string, E> {
  readonly _tag: Tag
  readonly request: HttpClientRequest.HttpClientRequest
  readonly response: HttpClientResponse.HttpClientResponse
  readonly cause: E
}

class SecretSantaApiClientErrorImpl extends Data.Error<{
  _tag: string
  cause: any
  request: HttpClientRequest.HttpClientRequest
  response: HttpClientResponse.HttpClientResponse
}> {}

export const SecretSantaApiClientError = <Tag extends string, E>(
  tag: Tag,
  cause: E,
  response: HttpClientResponse.HttpClientResponse,
): SecretSantaApiClientError<Tag, E> =>
  new SecretSantaApiClientErrorImpl({
    _tag: tag,
    cause,
    response,
    request: response.request,
  }) as any

