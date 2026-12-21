import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import type { SchemaError } from "effect/Schema"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Sse from "effect/encoding/Sse"
import * as HttpClient from "effect/http/HttpClient"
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

export type CreateListRequestJson = { readonly "name": string, readonly "exchangeDate"?: string | null, readonly "budget"?: string | null, readonly "description"?: string | null, readonly "passphrase": string } & { readonly [x: string]: Schema.Json }

export const CreateListRequestJson = Schema.StructWithRest(Schema.Struct({ "name": Schema.String.check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(120).annotate({ "expected": "a string with at most 120 code points" })), "exchangeDate": Schema.optionalKey(Schema.Union([Schema.String.check(Schema.isMaxCodePoints(64).annotate({ "expected": "a string with at most 64 code points" })), Schema.Null])), "budget": Schema.optionalKey(Schema.Union([Schema.String.check(Schema.isMaxCodePoints(64).annotate({ "expected": "a string with at most 64 code points" })), Schema.Null])), "description": Schema.optionalKey(Schema.Union([Schema.String.check(Schema.isMaxCodePoints(1000).annotate({ "expected": "a string with at most 1000 code points" })), Schema.Null])), "passphrase": Schema.String.check(Schema.isMinCodePoints(6).annotate({ "expected": "a string with at least 6 code points" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateList201 = { readonly "id": string, readonly "name": string, readonly "exchangeDate": string | null, readonly "budget": string | null, readonly "description": string | null, readonly "status": "draft" | "drawn", readonly "participants": globalThis.ReadonlyArray<{ readonly "id": string, readonly "listId": string, readonly "name": string, readonly "email": string, readonly "giftHint": string | null, readonly "assignment": { readonly "recipientId": string, readonly "recipientName": string, readonly "emailStatus": "pending" | "sent" | "failed", readonly "lastEmailSentAt": string | null, readonly "lastEmailError": string | null, readonly "revealedAt": string | null } & { readonly [x: string]: Schema.Json } | null, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }>, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }

export const CreateList201 = Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "name": Schema.String, "exchangeDate": Schema.Union([Schema.String, Schema.Null]), "budget": Schema.Union([Schema.String, Schema.Null]), "description": Schema.Union([Schema.String, Schema.Null]), "status": Schema.Literals(["draft", "drawn"]), "participants": Schema.Array(Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "listId": Schema.String, "name": Schema.String, "email": Schema.String, "giftHint": Schema.Union([Schema.String, Schema.Null]), "assignment": Schema.Union([Schema.StructWithRest(Schema.Struct({ "recipientId": Schema.String, "recipientName": Schema.String, "emailStatus": Schema.Literals(["pending", "sent", "failed"]), "lastEmailSentAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }), "lastEmailError": Schema.Union([Schema.String, Schema.Null]), "revealedAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateList400 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const CreateList400 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateList422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const CreateList422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateList429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const CreateList429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UnlockListPathParams = { readonly "id": string }

export const UnlockListPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type UnlockListRequestJson = { readonly "passphrase": string } & { readonly [x: string]: Schema.Json }

export const UnlockListRequestJson = Schema.StructWithRest(Schema.Struct({ "passphrase": Schema.String.check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UnlockList200 = { readonly "id": string, readonly "name": string, readonly "exchangeDate": string | null, readonly "budget": string | null, readonly "description": string | null, readonly "status": "draft" | "drawn", readonly "participants": globalThis.ReadonlyArray<{ readonly "id": string, readonly "listId": string, readonly "name": string, readonly "email": string, readonly "giftHint": string | null, readonly "assignment": { readonly "recipientId": string, readonly "recipientName": string, readonly "emailStatus": "pending" | "sent" | "failed", readonly "lastEmailSentAt": string | null, readonly "lastEmailError": string | null, readonly "revealedAt": string | null } & { readonly [x: string]: Schema.Json } | null, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }>, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }

export const UnlockList200 = Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "name": Schema.String, "exchangeDate": Schema.Union([Schema.String, Schema.Null]), "budget": Schema.Union([Schema.String, Schema.Null]), "description": Schema.Union([Schema.String, Schema.Null]), "status": Schema.Literals(["draft", "drawn"]), "participants": Schema.Array(Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "listId": Schema.String, "name": Schema.String, "email": Schema.String, "giftHint": Schema.Union([Schema.String, Schema.Null]), "assignment": Schema.Union([Schema.StructWithRest(Schema.Struct({ "recipientId": Schema.String, "recipientName": Schema.String, "emailStatus": Schema.Literals(["pending", "sent", "failed"]), "lastEmailSentAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }), "lastEmailError": Schema.Union([Schema.String, Schema.Null]), "revealedAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UnlockList401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UnlockList401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UnlockList404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UnlockList404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UnlockList422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UnlockList422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UnlockList429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UnlockList429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type LockListPathParams = { readonly "id": string }

export const LockListPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type LockList200 = { readonly "locked": true } & { readonly [x: string]: Schema.Json }

export const LockList200 = Schema.StructWithRest(Schema.Struct({ "locked": Schema.Literal(true) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type LockList422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const LockList422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type LockList429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const LockList429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetListPathParams = { readonly "id": string }

export const GetListPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type GetList200 = { readonly "id": string, readonly "name": string, readonly "exchangeDate": string | null, readonly "budget": string | null, readonly "description": string | null, readonly "status": "draft" | "drawn", readonly "participants": globalThis.ReadonlyArray<{ readonly "id": string, readonly "listId": string, readonly "name": string, readonly "email": string, readonly "giftHint": string | null, readonly "assignment": { readonly "recipientId": string, readonly "recipientName": string, readonly "emailStatus": "pending" | "sent" | "failed", readonly "lastEmailSentAt": string | null, readonly "lastEmailError": string | null, readonly "revealedAt": string | null } & { readonly [x: string]: Schema.Json } | null, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }>, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }

export const GetList200 = Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "name": Schema.String, "exchangeDate": Schema.Union([Schema.String, Schema.Null]), "budget": Schema.Union([Schema.String, Schema.Null]), "description": Schema.Union([Schema.String, Schema.Null]), "status": Schema.Literals(["draft", "drawn"]), "participants": Schema.Array(Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "listId": Schema.String, "name": Schema.String, "email": Schema.String, "giftHint": Schema.Union([Schema.String, Schema.Null]), "assignment": Schema.Union([Schema.StructWithRest(Schema.Struct({ "recipientId": Schema.String, "recipientName": Schema.String, "emailStatus": Schema.Literals(["pending", "sent", "failed"]), "lastEmailSentAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }), "lastEmailError": Schema.Union([Schema.String, Schema.Null]), "revealedAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetList401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetList401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetList404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetList404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetList422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetList422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetList429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetList429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DeleteListPathParams = { readonly "id": string }

export const DeleteListPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type DeleteList401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DeleteList401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DeleteList404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DeleteList404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DeleteList422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DeleteList422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DeleteList429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DeleteList429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateListPathParams = { readonly "id": string }

export const UpdateListPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type UpdateListRequestJson = { readonly "name"?: string, readonly "exchangeDate"?: string | null, readonly "budget"?: string | null, readonly "description"?: string | null } & { readonly [x: string]: Schema.Json }

export const UpdateListRequestJson = Schema.StructWithRest(Schema.Struct({ "name": Schema.optionalKey(Schema.String.check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(120).annotate({ "expected": "a string with at most 120 code points" }))), "exchangeDate": Schema.optionalKey(Schema.Union([Schema.String.check(Schema.isMaxCodePoints(64).annotate({ "expected": "a string with at most 64 code points" })), Schema.Null])), "budget": Schema.optionalKey(Schema.Union([Schema.String.check(Schema.isMaxCodePoints(64).annotate({ "expected": "a string with at most 64 code points" })), Schema.Null])), "description": Schema.optionalKey(Schema.Union([Schema.String.check(Schema.isMaxCodePoints(1000).annotate({ "expected": "a string with at most 1000 code points" })), Schema.Null])) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateList200 = { readonly "id": string, readonly "name": string, readonly "exchangeDate": string | null, readonly "budget": string | null, readonly "description": string | null, readonly "status": "draft" | "drawn", readonly "participants": globalThis.ReadonlyArray<{ readonly "id": string, readonly "listId": string, readonly "name": string, readonly "email": string, readonly "giftHint": string | null, readonly "assignment": { readonly "recipientId": string, readonly "recipientName": string, readonly "emailStatus": "pending" | "sent" | "failed", readonly "lastEmailSentAt": string | null, readonly "lastEmailError": string | null, readonly "revealedAt": string | null } & { readonly [x: string]: Schema.Json } | null, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }>, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }

export const UpdateList200 = Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "name": Schema.String, "exchangeDate": Schema.Union([Schema.String, Schema.Null]), "budget": Schema.Union([Schema.String, Schema.Null]), "description": Schema.Union([Schema.String, Schema.Null]), "status": Schema.Literals(["draft", "drawn"]), "participants": Schema.Array(Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "listId": Schema.String, "name": Schema.String, "email": Schema.String, "giftHint": Schema.Union([Schema.String, Schema.Null]), "assignment": Schema.Union([Schema.StructWithRest(Schema.Struct({ "recipientId": Schema.String, "recipientName": Schema.String, "emailStatus": Schema.Literals(["pending", "sent", "failed"]), "lastEmailSentAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }), "lastEmailError": Schema.Union([Schema.String, Schema.Null]), "revealedAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateList400 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UpdateList400 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateList401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UpdateList401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateList404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UpdateList404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateList422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UpdateList422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateList429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UpdateList429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DrawListPathParams = { readonly "id": string }

export const DrawListPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type DrawList200 = { readonly "id": string, readonly "name": string, readonly "exchangeDate": string | null, readonly "budget": string | null, readonly "description": string | null, readonly "status": "draft" | "drawn", readonly "participants": globalThis.ReadonlyArray<{ readonly "id": string, readonly "listId": string, readonly "name": string, readonly "email": string, readonly "giftHint": string | null, readonly "assignment": { readonly "recipientId": string, readonly "recipientName": string, readonly "emailStatus": "pending" | "sent" | "failed", readonly "lastEmailSentAt": string | null, readonly "lastEmailError": string | null, readonly "revealedAt": string | null } & { readonly [x: string]: Schema.Json } | null, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }>, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }

export const DrawList200 = Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "name": Schema.String, "exchangeDate": Schema.Union([Schema.String, Schema.Null]), "budget": Schema.Union([Schema.String, Schema.Null]), "description": Schema.Union([Schema.String, Schema.Null]), "status": Schema.Literals(["draft", "drawn"]), "participants": Schema.Array(Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "listId": Schema.String, "name": Schema.String, "email": Schema.String, "giftHint": Schema.Union([Schema.String, Schema.Null]), "assignment": Schema.Union([Schema.StructWithRest(Schema.Struct({ "recipientId": Schema.String, "recipientName": Schema.String, "emailStatus": Schema.Literals(["pending", "sent", "failed"]), "lastEmailSentAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }), "lastEmailError": Schema.Union([Schema.String, Schema.Null]), "revealedAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DrawList401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DrawList401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DrawList404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DrawList404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DrawList409 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DrawList409 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DrawList422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DrawList422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DrawList429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DrawList429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type RedrawListPathParams = { readonly "id": string }

export const RedrawListPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type RedrawList200 = { readonly "id": string, readonly "name": string, readonly "exchangeDate": string | null, readonly "budget": string | null, readonly "description": string | null, readonly "status": "draft" | "drawn", readonly "participants": globalThis.ReadonlyArray<{ readonly "id": string, readonly "listId": string, readonly "name": string, readonly "email": string, readonly "giftHint": string | null, readonly "assignment": { readonly "recipientId": string, readonly "recipientName": string, readonly "emailStatus": "pending" | "sent" | "failed", readonly "lastEmailSentAt": string | null, readonly "lastEmailError": string | null, readonly "revealedAt": string | null } & { readonly [x: string]: Schema.Json } | null, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }>, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }

export const RedrawList200 = Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "name": Schema.String, "exchangeDate": Schema.Union([Schema.String, Schema.Null]), "budget": Schema.Union([Schema.String, Schema.Null]), "description": Schema.Union([Schema.String, Schema.Null]), "status": Schema.Literals(["draft", "drawn"]), "participants": Schema.Array(Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "listId": Schema.String, "name": Schema.String, "email": Schema.String, "giftHint": Schema.Union([Schema.String, Schema.Null]), "assignment": Schema.Union([Schema.StructWithRest(Schema.Struct({ "recipientId": Schema.String, "recipientName": Schema.String, "emailStatus": Schema.Literals(["pending", "sent", "failed"]), "lastEmailSentAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }), "lastEmailError": Schema.Union([Schema.String, Schema.Null]), "revealedAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type RedrawList401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const RedrawList401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type RedrawList404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const RedrawList404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type RedrawList409 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const RedrawList409 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type RedrawList422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const RedrawList422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type RedrawList429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const RedrawList429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResetListPathParams = { readonly "id": string }

export const ResetListPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type ResetList200 = { readonly "id": string, readonly "name": string, readonly "exchangeDate": string | null, readonly "budget": string | null, readonly "description": string | null, readonly "status": "draft" | "drawn", readonly "participants": globalThis.ReadonlyArray<{ readonly "id": string, readonly "listId": string, readonly "name": string, readonly "email": string, readonly "giftHint": string | null, readonly "assignment": { readonly "recipientId": string, readonly "recipientName": string, readonly "emailStatus": "pending" | "sent" | "failed", readonly "lastEmailSentAt": string | null, readonly "lastEmailError": string | null, readonly "revealedAt": string | null } & { readonly [x: string]: Schema.Json } | null, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }>, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }

export const ResetList200 = Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "name": Schema.String, "exchangeDate": Schema.Union([Schema.String, Schema.Null]), "budget": Schema.Union([Schema.String, Schema.Null]), "description": Schema.Union([Schema.String, Schema.Null]), "status": Schema.Literals(["draft", "drawn"]), "participants": Schema.Array(Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "listId": Schema.String, "name": Schema.String, "email": Schema.String, "giftHint": Schema.Union([Schema.String, Schema.Null]), "assignment": Schema.Union([Schema.StructWithRest(Schema.Struct({ "recipientId": Schema.String, "recipientName": Schema.String, "emailStatus": Schema.Literals(["pending", "sent", "failed"]), "lastEmailSentAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }), "lastEmailError": Schema.Union([Schema.String, Schema.Null]), "revealedAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResetList401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResetList401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResetList404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResetList404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResetList409 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResetList409 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResetList422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResetList422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResetList429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResetList429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendListEmailsPathParams = { readonly "id": string }

export const ResendListEmailsPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type ResendListEmailsRequestJson = { readonly "scope": "all" | "unopened" } & { readonly [x: string]: Schema.Json }

export const ResendListEmailsRequestJson = Schema.StructWithRest(Schema.Struct({ "scope": Schema.Literals(["all", "unopened"]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendListEmails200 = { readonly "queuedCount": number, readonly "skippedCooldownCount": number } & { readonly [x: string]: Schema.Json }

export const ResendListEmails200 = Schema.StructWithRest(Schema.Struct({ "queuedCount": Schema.Int.check(Schema.isGreaterThanOrEqualTo(0).annotate({ "expected": "a value greater than or equal to 0" })), "skippedCooldownCount": Schema.Int.check(Schema.isGreaterThanOrEqualTo(0).annotate({ "expected": "a value greater than or equal to 0" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendListEmails400 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResendListEmails400 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendListEmails401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResendListEmails401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendListEmails404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResendListEmails404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendListEmails409 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResendListEmails409 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendListEmails422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResendListEmails422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendListEmails429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResendListEmails429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type LiveListPathParams = { readonly "id": string }

export const LiveListPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type LiveList200Sse = string

export const LiveList200Sse = Schema.String

export type LiveList401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const LiveList401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type LiveList404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const LiveList404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type LiveList422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const LiveList422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type LiveList429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const LiveList429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type LiveList503 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const LiveList503 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateParticipantPathParams = { readonly "id": string }

export const CreateParticipantPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type CreateParticipantRequestJson = { readonly "name": string, readonly "email": string, readonly "giftHint"?: string | null } & { readonly [x: string]: Schema.Json }

export const CreateParticipantRequestJson = Schema.StructWithRest(Schema.Struct({ "name": Schema.String.check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(120).annotate({ "expected": "a string with at most 120 code points" })), "email": Schema.String.annotate({ "format": "email" }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(254).annotate({ "expected": "a string with at most 254 code points" })), "giftHint": Schema.optionalKey(Schema.Union([Schema.String.check(Schema.isMaxCodePoints(500).annotate({ "expected": "a string with at most 500 code points" })), Schema.Null])) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateParticipant201 = { readonly "id": string, readonly "listId": string, readonly "name": string, readonly "email": string, readonly "giftHint": string | null, readonly "assignment": { readonly "recipientId": string, readonly "recipientName": string, readonly "emailStatus": "pending" | "sent" | "failed", readonly "lastEmailSentAt": string | null, readonly "lastEmailError": string | null, readonly "revealedAt": string | null } & { readonly [x: string]: Schema.Json } | null, readonly "createdAt": string, readonly "updatedAt": string, readonly "affectedGiver": { readonly "id": string, readonly "name": string, readonly "wasRevealed": boolean } & { readonly [x: string]: Schema.Json } | null } & { readonly [x: string]: Schema.Json }

export const CreateParticipant201 = Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "listId": Schema.String, "name": Schema.String, "email": Schema.String, "giftHint": Schema.Union([Schema.String, Schema.Null]), "assignment": Schema.Union([Schema.StructWithRest(Schema.Struct({ "recipientId": Schema.String, "recipientName": Schema.String, "emailStatus": Schema.Literals(["pending", "sent", "failed"]), "lastEmailSentAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }), "lastEmailError": Schema.Union([Schema.String, Schema.Null]), "revealedAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }), "affectedGiver": Schema.Union([Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "name": Schema.String, "wasRevealed": Schema.Boolean }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateParticipant400 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const CreateParticipant400 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateParticipant401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const CreateParticipant401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateParticipant404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const CreateParticipant404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateParticipant409 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const CreateParticipant409 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateParticipant422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const CreateParticipant422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type CreateParticipant429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const CreateParticipant429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DeleteParticipantPathParams = { readonly "id": string, readonly "participantId": string }

export const DeleteParticipantPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })), "participantId": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440001"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type DeleteParticipant200 = { readonly "deletedParticipantId": string, readonly "affectedGiver": { readonly "id": string, readonly "name": string, readonly "wasRevealed": boolean } & { readonly [x: string]: Schema.Json } | null } & { readonly [x: string]: Schema.Json }

export const DeleteParticipant200 = Schema.StructWithRest(Schema.Struct({ "deletedParticipantId": Schema.String, "affectedGiver": Schema.Union([Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "name": Schema.String, "wasRevealed": Schema.Boolean }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DeleteParticipant401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DeleteParticipant401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DeleteParticipant404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DeleteParticipant404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DeleteParticipant409 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DeleteParticipant409 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DeleteParticipant422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DeleteParticipant422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type DeleteParticipant429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const DeleteParticipant429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateParticipantPathParams = { readonly "id": string, readonly "participantId": string }

export const UpdateParticipantPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })), "participantId": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440001"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type UpdateParticipantRequestJson = { readonly "name"?: string, readonly "email"?: string, readonly "giftHint"?: string | null } & { readonly [x: string]: Schema.Json }

export const UpdateParticipantRequestJson = Schema.StructWithRest(Schema.Struct({ "name": Schema.optionalKey(Schema.String.check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(120).annotate({ "expected": "a string with at most 120 code points" }))), "email": Schema.optionalKey(Schema.String.annotate({ "format": "email" }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(254).annotate({ "expected": "a string with at most 254 code points" }))), "giftHint": Schema.optionalKey(Schema.Union([Schema.String.check(Schema.isMaxCodePoints(500).annotate({ "expected": "a string with at most 500 code points" })), Schema.Null])) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateParticipant200 = { readonly "id": string, readonly "listId": string, readonly "name": string, readonly "email": string, readonly "giftHint": string | null, readonly "assignment": { readonly "recipientId": string, readonly "recipientName": string, readonly "emailStatus": "pending" | "sent" | "failed", readonly "lastEmailSentAt": string | null, readonly "lastEmailError": string | null, readonly "revealedAt": string | null } & { readonly [x: string]: Schema.Json } | null, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }

export const UpdateParticipant200 = Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "listId": Schema.String, "name": Schema.String, "email": Schema.String, "giftHint": Schema.Union([Schema.String, Schema.Null]), "assignment": Schema.Union([Schema.StructWithRest(Schema.Struct({ "recipientId": Schema.String, "recipientName": Schema.String, "emailStatus": Schema.Literals(["pending", "sent", "failed"]), "lastEmailSentAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }), "lastEmailError": Schema.Union([Schema.String, Schema.Null]), "revealedAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateParticipant400 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UpdateParticipant400 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateParticipant401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UpdateParticipant401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateParticipant404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UpdateParticipant404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateParticipant409 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UpdateParticipant409 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateParticipant422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UpdateParticipant422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UpdateParticipant429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UpdateParticipant429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendParticipantEmailPathParams = { readonly "id": string, readonly "participantId": string }

export const ResendParticipantEmailPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })), "participantId": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440001"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type ResendParticipantEmail200 = { readonly "id": string, readonly "listId": string, readonly "name": string, readonly "email": string, readonly "giftHint": string | null, readonly "assignment": { readonly "recipientId": string, readonly "recipientName": string, readonly "emailStatus": "pending" | "sent" | "failed", readonly "lastEmailSentAt": string | null, readonly "lastEmailError": string | null, readonly "revealedAt": string | null } & { readonly [x: string]: Schema.Json } | null, readonly "createdAt": string, readonly "updatedAt": string } & { readonly [x: string]: Schema.Json }

export const ResendParticipantEmail200 = Schema.StructWithRest(Schema.Struct({ "id": Schema.String, "listId": Schema.String, "name": Schema.String, "email": Schema.String, "giftHint": Schema.Union([Schema.String, Schema.Null]), "assignment": Schema.Union([Schema.StructWithRest(Schema.Struct({ "recipientId": Schema.String, "recipientName": Schema.String, "emailStatus": Schema.Literals(["pending", "sent", "failed"]), "lastEmailSentAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }), "lastEmailError": Schema.Union([Schema.String, Schema.Null]), "revealedAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]), Schema.Null]), "createdAt": Schema.String.annotate({ "format": "date-time" }), "updatedAt": Schema.String.annotate({ "format": "date-time" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendParticipantEmail401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResendParticipantEmail401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendParticipantEmail404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResendParticipantEmail404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendParticipantEmail409 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResendParticipantEmail409 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendParticipantEmail422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResendParticipantEmail422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type ResendParticipantEmail429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const ResendParticipantEmail429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetParticipantRevealLinkPathParams = { readonly "id": string, readonly "participantId": string }

export const GetParticipantRevealLinkPathParams = Schema.Struct({ "id": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440000"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })), "participantId": Schema.String.annotate({ "examples": ["550e8400-e29b-41d4-a716-446655440001"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(128).annotate({ "expected": "a string with at most 128 code points" })) })

export type GetParticipantRevealLink200 = { readonly "revealUrl": string } & { readonly [x: string]: Schema.Json }

export const GetParticipantRevealLink200 = Schema.StructWithRest(Schema.Struct({ "revealUrl": Schema.String.annotate({ "format": "uri" }) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetParticipantRevealLink401 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetParticipantRevealLink401 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetParticipantRevealLink404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetParticipantRevealLink404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetParticipantRevealLink409 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetParticipantRevealLink409 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetParticipantRevealLink422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetParticipantRevealLink422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetParticipantRevealLink429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetParticipantRevealLink429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetRevealPathParams = { readonly "token": string }

export const GetRevealPathParams = Schema.Struct({ "token": Schema.String.annotate({ "examples": ["w8x3-9vL2pQ7rN5mK1jH4gF6dS0aZ8cX3bV2nM4kP7q"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(256).annotate({ "expected": "a string with at most 256 code points" })) })

export type GetReveal200 = { readonly "listName": string, readonly "exchangeDate": string | null, readonly "budget": string | null, readonly "description": string | null, readonly "giverName": string, readonly "recipientGiftHint": string | null, readonly "revealed": boolean, readonly "revealedAt": string | null, readonly "recipientName": string | null } & { readonly [x: string]: Schema.Json }

export const GetReveal200 = Schema.StructWithRest(Schema.Struct({ "listName": Schema.String, "exchangeDate": Schema.Union([Schema.String, Schema.Null]), "budget": Schema.Union([Schema.String, Schema.Null]), "description": Schema.Union([Schema.String, Schema.Null]), "giverName": Schema.String, "recipientGiftHint": Schema.Union([Schema.String, Schema.Null]), "revealed": Schema.Boolean, "revealedAt": Schema.Union([Schema.String, Schema.Null]).annotate({ "format": "date-time" }), "recipientName": Schema.Union([Schema.String, Schema.Null]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetReveal404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetReveal404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetReveal422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetReveal422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type GetReveal429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const GetReveal429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UnwrapRevealPathParams = { readonly "token": string }

export const UnwrapRevealPathParams = Schema.Struct({ "token": Schema.String.annotate({ "examples": ["w8x3-9vL2pQ7rN5mK1jH4gF6dS0aZ8cX3bV2nM4kP7q"] }).check(Schema.isMinLength(1).annotate({ "expected": "a value with a length of at least 1" })).check(Schema.isMaxCodePoints(256).annotate({ "expected": "a string with at most 256 code points" })) })

export type UnwrapReveal200 = { readonly "listName": string, readonly "exchangeDate": string | null, readonly "budget": string | null, readonly "description": string | null, readonly "giverName": string, readonly "recipientGiftHint": string | null, readonly "revealed": true, readonly "revealedAt": string, readonly "recipientName": string } & { readonly [x: string]: Schema.Json }

export const UnwrapReveal200 = Schema.StructWithRest(Schema.Struct({ "listName": Schema.String, "exchangeDate": Schema.Union([Schema.String, Schema.Null]), "budget": Schema.Union([Schema.String, Schema.Null]), "description": Schema.Union([Schema.String, Schema.Null]), "giverName": Schema.String, "recipientGiftHint": Schema.Union([Schema.String, Schema.Null]), "revealed": Schema.Literal(true), "revealedAt": Schema.String.annotate({ "format": "date-time" }), "recipientName": Schema.String }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UnwrapReveal404 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UnwrapReveal404 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UnwrapReveal422 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UnwrapReveal422 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

export type UnwrapReveal429 = { readonly "error": { readonly "code": string, readonly "message": string, readonly "requestId": string, readonly "details"?: Schema.Json } & { readonly [x: string]: Schema.Json } } & { readonly [x: string]: Schema.Json }

export const UnwrapReveal429 = Schema.StructWithRest(Schema.Struct({ "error": Schema.StructWithRest(Schema.Struct({ "code": Schema.String, "message": Schema.String, "requestId": Schema.String, "details": Schema.optionalKey(Schema.Json.annotate({ "expected": "JSON value" })) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))]) }), [Schema.Record(Schema.String, Schema.Json.annotate({ "expected": "JSON value" }))])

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
  const __encodePathParam = (
    name: string,
    value: unknown,
    style: "simple" | "label" | "matrix",
    explode: boolean,
  ): string => {
    const encode = (value: unknown): string => {
      if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
        throw new TypeError("Path parameters must be scalars or arrays of scalars")
      }
      return encodeURIComponent(String(value)).replace(/[!'()*]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase())
    }
    const values = Array.isArray(value) ? value.map(encode) : [encode(value)]
    if (values.length === 0) throw new TypeError("Path parameter arrays must be non-empty")
    switch (style) {
      case "simple": {
        const result = values.join(",")
        if (result === "") throw new TypeError("Path parameters must be non-empty")
        return result
      }
      case "label": return "." + values.join(explode ? "." : ",")
      case "matrix": {
        const prefix = ";" + encode(name)
        return explode
          ? values.map((value) => prefix + (value === "" ? "" : "=" + value)).join("")
          : prefix + "=" + values.join(",")
      }
    }
  }
  const __makePathRequest = (
    method: (url: string) => HttpClientRequest.HttpClientRequest,
    parameters: ReadonlyArray<unknown>,
    getPath: () => string,
  ) => Effect.suspend(() => {
    const fail = (description: string, cause?: unknown) => Effect.fail(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.InvalidUrlError({
          request: method(""),
          cause,
          description,
        }),
      }),
    )
    if (parameters.some((value) => typeof value === "string" && (value === "" || /^(?:\.|%2e){1,2}$/i.test(value)))) {
      return fail("Path parameters must be non-empty and cannot be dot segments")
    }
    let path: string
    try {
      path = getPath()
    } catch (cause) {
      return fail("Failed to encode path parameter", cause)
    }
    if (path.split("/").some((segment) => /^(?:\.|%2e){1,2}$/i.test(segment))) {
      return fail("Request paths cannot contain dot segments")
    }
    return Effect.succeed(method(path))
  })
  const executeStreamRequest = (request: HttpClientRequest.HttpClientRequest) =>
    Effect.suspend(() =>
      options.transformClient
        ? Effect.flatMap(options.transformClient(httpClient), (client) => HttpClient.filterStatusOk(client).execute(request))
        : HttpClient.filterStatusOk(httpClient).execute(request)
    )
  const sseRequest = <
     Type,
     DecodingServices
    >(
      schema: Schema.ConstraintDecoder<Type, DecodingServices>
    ) =>
    (
      request: HttpClientRequest.HttpClientRequest
    ): Stream.Stream<
      { readonly event: string; readonly id: string | undefined; readonly data: Type },
      E | HttpClientError.HttpClientError | SchemaError | Sse.Retry | Sse.SseError,
      R | DecodingServices
    > =>
      executeStreamRequest(request).pipe(
        Effect.map((response) => response.stream),
        Stream.unwrap,
        Stream.decodeText(),
        Stream.pipeThroughChannel(Sse.decodeDataSchema(schema))
      )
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
    ),
    "createList": (options: Parameters<SecretSantaApiClient["createList"]>[0]) => HttpClientRequest.post("/api/v1/lists").pipe(
      HttpClientRequest.bodyJsonUnsafe(options.payload),
      withResponse(options.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(CreateList201),
      "400": decodeError("CreateList400", CreateList400),
      "422": decodeError("CreateList422", CreateList422),
      "429": decodeError("CreateList429", CreateList429),
      orElse: unexpectedStatus
    }))
    ),
    "unlockList": (id, options: Parameters<SecretSantaApiClient["unlockList"]>[1]) => __makePathRequest(HttpClientRequest.post, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/unlock").pipe(
    Effect.flatMap((request) => request.pipe(
      HttpClientRequest.bodyJsonUnsafe(options.payload),
      withResponse(options.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(UnlockList200),
      "401": decodeError("UnlockList401", UnlockList401),
      "404": decodeError("UnlockList404", UnlockList404),
      "422": decodeError("UnlockList422", UnlockList422),
      "429": decodeError("UnlockList429", UnlockList429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "lockList": (id, options: Parameters<SecretSantaApiClient["lockList"]>[1]) => __makePathRequest(HttpClientRequest.post, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/lock").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(LockList200),
      "422": decodeError("LockList422", LockList422),
      "429": decodeError("LockList429", LockList429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "getList": (id, options: Parameters<SecretSantaApiClient["getList"]>[1]) => __makePathRequest(HttpClientRequest.get, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(GetList200),
      "401": decodeError("GetList401", GetList401),
      "404": decodeError("GetList404", GetList404),
      "422": decodeError("GetList422", GetList422),
      "429": decodeError("GetList429", GetList429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "deleteList": (id, options: Parameters<SecretSantaApiClient["deleteList"]>[1]) => __makePathRequest(HttpClientRequest.delete, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "401": decodeError("DeleteList401", DeleteList401),
      "404": decodeError("DeleteList404", DeleteList404),
      "422": decodeError("DeleteList422", DeleteList422),
      "429": decodeError("DeleteList429", DeleteList429),
      "204": () => Effect.void,
      orElse: unexpectedStatus
    }))
    ))
  ),
    "updateList": (id, options: Parameters<SecretSantaApiClient["updateList"]>[1]) => __makePathRequest(HttpClientRequest.patch, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "").pipe(
    Effect.flatMap((request) => request.pipe(
      HttpClientRequest.bodyJsonUnsafe(options.payload),
      withResponse(options.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(UpdateList200),
      "400": decodeError("UpdateList400", UpdateList400),
      "401": decodeError("UpdateList401", UpdateList401),
      "404": decodeError("UpdateList404", UpdateList404),
      "422": decodeError("UpdateList422", UpdateList422),
      "429": decodeError("UpdateList429", UpdateList429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "drawList": (id, options: Parameters<SecretSantaApiClient["drawList"]>[1]) => __makePathRequest(HttpClientRequest.post, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/draw").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(DrawList200),
      "401": decodeError("DrawList401", DrawList401),
      "404": decodeError("DrawList404", DrawList404),
      "409": decodeError("DrawList409", DrawList409),
      "422": decodeError("DrawList422", DrawList422),
      "429": decodeError("DrawList429", DrawList429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "redrawList": (id, options: Parameters<SecretSantaApiClient["redrawList"]>[1]) => __makePathRequest(HttpClientRequest.post, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/redraw").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(RedrawList200),
      "401": decodeError("RedrawList401", RedrawList401),
      "404": decodeError("RedrawList404", RedrawList404),
      "409": decodeError("RedrawList409", RedrawList409),
      "422": decodeError("RedrawList422", RedrawList422),
      "429": decodeError("RedrawList429", RedrawList429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "resetList": (id, options: Parameters<SecretSantaApiClient["resetList"]>[1]) => __makePathRequest(HttpClientRequest.post, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/reset").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(ResetList200),
      "401": decodeError("ResetList401", ResetList401),
      "404": decodeError("ResetList404", ResetList404),
      "409": decodeError("ResetList409", ResetList409),
      "422": decodeError("ResetList422", ResetList422),
      "429": decodeError("ResetList429", ResetList429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "resendListEmails": (id, options: Parameters<SecretSantaApiClient["resendListEmails"]>[1]) => __makePathRequest(HttpClientRequest.post, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/resend").pipe(
    Effect.flatMap((request) => request.pipe(
      HttpClientRequest.bodyJsonUnsafe(options.payload),
      withResponse(options.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(ResendListEmails200),
      "400": decodeError("ResendListEmails400", ResendListEmails400),
      "401": decodeError("ResendListEmails401", ResendListEmails401),
      "404": decodeError("ResendListEmails404", ResendListEmails404),
      "409": decodeError("ResendListEmails409", ResendListEmails409),
      "422": decodeError("ResendListEmails422", ResendListEmails422),
      "429": decodeError("ResendListEmails429", ResendListEmails429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "liveList": (id, options: Parameters<SecretSantaApiClient["liveList"]>[1]) => __makePathRequest(HttpClientRequest.get, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/live").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "401": decodeError("LiveList401", LiveList401),
      "404": decodeError("LiveList404", LiveList404),
      "422": decodeError("LiveList422", LiveList422),
      "429": decodeError("LiveList429", LiveList429),
      "503": decodeError("LiveList503", LiveList503),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "liveListSse": (id) => Stream.unwrap(__makePathRequest(HttpClientRequest.get, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/live").pipe(
    Effect.map((request) => request.pipe(
      sseRequest(LiveList200Sse)
    ))
  )),
    "createParticipant": (id, options: Parameters<SecretSantaApiClient["createParticipant"]>[1]) => __makePathRequest(HttpClientRequest.post, [id], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/participants").pipe(
    Effect.flatMap((request) => request.pipe(
      HttpClientRequest.bodyJsonUnsafe(options.payload),
      withResponse(options.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(CreateParticipant201),
      "400": decodeError("CreateParticipant400", CreateParticipant400),
      "401": decodeError("CreateParticipant401", CreateParticipant401),
      "404": decodeError("CreateParticipant404", CreateParticipant404),
      "409": decodeError("CreateParticipant409", CreateParticipant409),
      "422": decodeError("CreateParticipant422", CreateParticipant422),
      "429": decodeError("CreateParticipant429", CreateParticipant429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "deleteParticipant": (id, participantId, options: Parameters<SecretSantaApiClient["deleteParticipant"]>[2]) => __makePathRequest(HttpClientRequest.delete, [id, participantId], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/participants/" + __encodePathParam("participantId", participantId, "simple", false) + "").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(DeleteParticipant200),
      "401": decodeError("DeleteParticipant401", DeleteParticipant401),
      "404": decodeError("DeleteParticipant404", DeleteParticipant404),
      "409": decodeError("DeleteParticipant409", DeleteParticipant409),
      "422": decodeError("DeleteParticipant422", DeleteParticipant422),
      "429": decodeError("DeleteParticipant429", DeleteParticipant429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "updateParticipant": (id, participantId, options: Parameters<SecretSantaApiClient["updateParticipant"]>[2]) => __makePathRequest(HttpClientRequest.patch, [id, participantId], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/participants/" + __encodePathParam("participantId", participantId, "simple", false) + "").pipe(
    Effect.flatMap((request) => request.pipe(
      HttpClientRequest.bodyJsonUnsafe(options.payload),
      withResponse(options.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(UpdateParticipant200),
      "400": decodeError("UpdateParticipant400", UpdateParticipant400),
      "401": decodeError("UpdateParticipant401", UpdateParticipant401),
      "404": decodeError("UpdateParticipant404", UpdateParticipant404),
      "409": decodeError("UpdateParticipant409", UpdateParticipant409),
      "422": decodeError("UpdateParticipant422", UpdateParticipant422),
      "429": decodeError("UpdateParticipant429", UpdateParticipant429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "resendParticipantEmail": (id, participantId, options: Parameters<SecretSantaApiClient["resendParticipantEmail"]>[2]) => __makePathRequest(HttpClientRequest.post, [id, participantId], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/participants/" + __encodePathParam("participantId", participantId, "simple", false) + "/resend").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(ResendParticipantEmail200),
      "401": decodeError("ResendParticipantEmail401", ResendParticipantEmail401),
      "404": decodeError("ResendParticipantEmail404", ResendParticipantEmail404),
      "409": decodeError("ResendParticipantEmail409", ResendParticipantEmail409),
      "422": decodeError("ResendParticipantEmail422", ResendParticipantEmail422),
      "429": decodeError("ResendParticipantEmail429", ResendParticipantEmail429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "getParticipantRevealLink": (id, participantId, options: Parameters<SecretSantaApiClient["getParticipantRevealLink"]>[2]) => __makePathRequest(HttpClientRequest.get, [id, participantId], () => "/api/v1/lists/" + __encodePathParam("id", id, "simple", false) + "/participants/" + __encodePathParam("participantId", participantId, "simple", false) + "/reveal-link").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(GetParticipantRevealLink200),
      "401": decodeError("GetParticipantRevealLink401", GetParticipantRevealLink401),
      "404": decodeError("GetParticipantRevealLink404", GetParticipantRevealLink404),
      "409": decodeError("GetParticipantRevealLink409", GetParticipantRevealLink409),
      "422": decodeError("GetParticipantRevealLink422", GetParticipantRevealLink422),
      "429": decodeError("GetParticipantRevealLink429", GetParticipantRevealLink429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "getReveal": (token, options: Parameters<SecretSantaApiClient["getReveal"]>[1]) => __makePathRequest(HttpClientRequest.get, [token], () => "/api/v1/reveal/" + __encodePathParam("token", token, "simple", false) + "").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(GetReveal200),
      "404": decodeError("GetReveal404", GetReveal404),
      "422": decodeError("GetReveal422", GetReveal422),
      "429": decodeError("GetReveal429", GetReveal429),
      orElse: unexpectedStatus
    }))
    ))
  ),
    "unwrapReveal": (token, options: Parameters<SecretSantaApiClient["unwrapReveal"]>[1]) => __makePathRequest(HttpClientRequest.post, [token], () => "/api/v1/reveal/" + __encodePathParam("token", token, "simple", false) + "/unwrap").pipe(
    Effect.flatMap((request) => request.pipe(
      withResponse(options?.config)(HttpClientResponse.matchStatus({
      "2xx": decodeSuccess(UnwrapReveal200),
      "404": decodeError("UnwrapReveal404", UnwrapReveal404),
      "422": decodeError("UnwrapReveal422", UnwrapReveal422),
      "429": decodeError("UnwrapReveal429", UnwrapReveal429),
      orElse: unexpectedStatus
    }))
    ))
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
  /**
* Create a new Secret Santa List
*/
readonly "createList": {
    <Config extends OperationConfig | undefined = undefined>(options: { readonly payload: typeof CreateListRequestJson.Encoded; readonly config: Config }): Effect.Effect<WithOptionalResponse<CreateList201, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"CreateList400", CreateList400> | SecretSantaApiClientError<"CreateList422", CreateList422> | SecretSantaApiClientError<"CreateList429", CreateList429>, R>;
    <Config extends OperationConfig | undefined = undefined>(options: { readonly payload: typeof CreateListRequestJson.Encoded; readonly config?: Config | undefined }): Effect.Effect<WithOptionalResponse<CreateList201, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"CreateList400", CreateList400> | SecretSantaApiClientError<"CreateList422", CreateList422> | SecretSantaApiClientError<"CreateList429", CreateList429>, R>;
  }
  /**
* Unlock a Secret Santa List with its List Passphrase
*/
readonly "unlockList": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof UnlockListPathParams.Encoded)["id"], options: { readonly payload: typeof UnlockListRequestJson.Encoded; readonly config: Config }): Effect.Effect<WithOptionalResponse<UnlockList200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"UnlockList401", UnlockList401> | SecretSantaApiClientError<"UnlockList404", UnlockList404> | SecretSantaApiClientError<"UnlockList422", UnlockList422> | SecretSantaApiClientError<"UnlockList429", UnlockList429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof UnlockListPathParams.Encoded)["id"], options: { readonly payload: typeof UnlockListRequestJson.Encoded; readonly config?: Config | undefined }): Effect.Effect<WithOptionalResponse<UnlockList200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"UnlockList401", UnlockList401> | SecretSantaApiClientError<"UnlockList404", UnlockList404> | SecretSantaApiClientError<"UnlockList422", UnlockList422> | SecretSantaApiClientError<"UnlockList429", UnlockList429>, R>;
  }
  /**
* Lock a Secret Santa List on this browser session
*/
readonly "lockList": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof LockListPathParams.Encoded)["id"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<LockList200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"LockList422", LockList422> | SecretSantaApiClientError<"LockList429", LockList429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof LockListPathParams.Encoded)["id"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<LockList200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"LockList422", LockList422> | SecretSantaApiClientError<"LockList429", LockList429>, R>;
  }
  /**
* Get an unlocked Secret Santa List
*/
readonly "getList": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof GetListPathParams.Encoded)["id"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<GetList200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"GetList401", GetList401> | SecretSantaApiClientError<"GetList404", GetList404> | SecretSantaApiClientError<"GetList422", GetList422> | SecretSantaApiClientError<"GetList429", GetList429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof GetListPathParams.Encoded)["id"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<GetList200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"GetList401", GetList401> | SecretSantaApiClientError<"GetList404", GetList404> | SecretSantaApiClientError<"GetList422", GetList422> | SecretSantaApiClientError<"GetList429", GetList429>, R>;
  }
  /**
* Permanently delete a Secret Santa List
*/
readonly "deleteList": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof DeleteListPathParams.Encoded)["id"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<void, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"DeleteList401", DeleteList401> | SecretSantaApiClientError<"DeleteList404", DeleteList404> | SecretSantaApiClientError<"DeleteList422", DeleteList422> | SecretSantaApiClientError<"DeleteList429", DeleteList429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof DeleteListPathParams.Encoded)["id"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<void, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"DeleteList401", DeleteList401> | SecretSantaApiClientError<"DeleteList404", DeleteList404> | SecretSantaApiClientError<"DeleteList422", DeleteList422> | SecretSantaApiClientError<"DeleteList429", DeleteList429>, R>;
  }
  /**
* Update Secret Santa List details
*/
readonly "updateList": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof UpdateListPathParams.Encoded)["id"], options: { readonly payload: typeof UpdateListRequestJson.Encoded; readonly config: Config }): Effect.Effect<WithOptionalResponse<UpdateList200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"UpdateList400", UpdateList400> | SecretSantaApiClientError<"UpdateList401", UpdateList401> | SecretSantaApiClientError<"UpdateList404", UpdateList404> | SecretSantaApiClientError<"UpdateList422", UpdateList422> | SecretSantaApiClientError<"UpdateList429", UpdateList429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof UpdateListPathParams.Encoded)["id"], options: { readonly payload: typeof UpdateListRequestJson.Encoded; readonly config?: Config | undefined }): Effect.Effect<WithOptionalResponse<UpdateList200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"UpdateList400", UpdateList400> | SecretSantaApiClientError<"UpdateList401", UpdateList401> | SecretSantaApiClientError<"UpdateList404", UpdateList404> | SecretSantaApiClientError<"UpdateList422", UpdateList422> | SecretSantaApiClientError<"UpdateList429", UpdateList429>, R>;
  }
  /**
* Run the Secret Santa draw and enqueue initial invite emails
*/
readonly "drawList": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof DrawListPathParams.Encoded)["id"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<DrawList200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"DrawList401", DrawList401> | SecretSantaApiClientError<"DrawList404", DrawList404> | SecretSantaApiClientError<"DrawList409", DrawList409> | SecretSantaApiClientError<"DrawList422", DrawList422> | SecretSantaApiClientError<"DrawList429", DrawList429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof DrawListPathParams.Encoded)["id"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<DrawList200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"DrawList401", DrawList401> | SecretSantaApiClientError<"DrawList404", DrawList404> | SecretSantaApiClientError<"DrawList409", DrawList409> | SecretSantaApiClientError<"DrawList422", DrawList422> | SecretSantaApiClientError<"DrawList429", DrawList429>, R>;
  }
  /**
* Redraw all Secret Santa Assignments with a fresh cycle and updated emails
*/
readonly "redrawList": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof RedrawListPathParams.Encoded)["id"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<RedrawList200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"RedrawList401", RedrawList401> | SecretSantaApiClientError<"RedrawList404", RedrawList404> | SecretSantaApiClientError<"RedrawList409", RedrawList409> | SecretSantaApiClientError<"RedrawList422", RedrawList422> | SecretSantaApiClientError<"RedrawList429", RedrawList429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof RedrawListPathParams.Encoded)["id"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<RedrawList200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"RedrawList401", RedrawList401> | SecretSantaApiClientError<"RedrawList404", RedrawList404> | SecretSantaApiClientError<"RedrawList409", RedrawList409> | SecretSantaApiClientError<"RedrawList422", RedrawList422> | SecretSantaApiClientError<"RedrawList429", RedrawList429>, R>;
  }
  /**
* Reset a Drawn Secret Santa List back to Draft and revoke all Reveal Links
*/
readonly "resetList": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof ResetListPathParams.Encoded)["id"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<ResetList200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"ResetList401", ResetList401> | SecretSantaApiClientError<"ResetList404", ResetList404> | SecretSantaApiClientError<"ResetList409", ResetList409> | SecretSantaApiClientError<"ResetList422", ResetList422> | SecretSantaApiClientError<"ResetList429", ResetList429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof ResetListPathParams.Encoded)["id"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<ResetList200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"ResetList401", ResetList401> | SecretSantaApiClientError<"ResetList404", ResetList404> | SecretSantaApiClientError<"ResetList409", ResetList409> | SecretSantaApiClientError<"ResetList422", ResetList422> | SecretSantaApiClientError<"ResetList429", ResetList429>, R>;
  }
  /**
* Resend reveal invite emails to all or unopened Participants
*/
readonly "resendListEmails": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof ResendListEmailsPathParams.Encoded)["id"], options: { readonly payload: typeof ResendListEmailsRequestJson.Encoded; readonly config: Config }): Effect.Effect<WithOptionalResponse<ResendListEmails200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"ResendListEmails400", ResendListEmails400> | SecretSantaApiClientError<"ResendListEmails401", ResendListEmails401> | SecretSantaApiClientError<"ResendListEmails404", ResendListEmails404> | SecretSantaApiClientError<"ResendListEmails409", ResendListEmails409> | SecretSantaApiClientError<"ResendListEmails422", ResendListEmails422> | SecretSantaApiClientError<"ResendListEmails429", ResendListEmails429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof ResendListEmailsPathParams.Encoded)["id"], options: { readonly payload: typeof ResendListEmailsRequestJson.Encoded; readonly config?: Config | undefined }): Effect.Effect<WithOptionalResponse<ResendListEmails200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"ResendListEmails400", ResendListEmails400> | SecretSantaApiClientError<"ResendListEmails401", ResendListEmails401> | SecretSantaApiClientError<"ResendListEmails404", ResendListEmails404> | SecretSantaApiClientError<"ResendListEmails409", ResendListEmails409> | SecretSantaApiClientError<"ResendListEmails422", ResendListEmails422> | SecretSantaApiClientError<"ResendListEmails429", ResendListEmails429>, R>;
  }
  /**
* Subscribe to live Secret Santa List status updates via SSE
*/
readonly "liveList": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof LiveListPathParams.Encoded)["id"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<void, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"LiveList401", LiveList401> | SecretSantaApiClientError<"LiveList404", LiveList404> | SecretSantaApiClientError<"LiveList422", LiveList422> | SecretSantaApiClientError<"LiveList429", LiveList429> | SecretSantaApiClientError<"LiveList503", LiveList503>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof LiveListPathParams.Encoded)["id"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<void, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"LiveList401", LiveList401> | SecretSantaApiClientError<"LiveList404", LiveList404> | SecretSantaApiClientError<"LiveList422", LiveList422> | SecretSantaApiClientError<"LiveList429", LiveList429> | SecretSantaApiClientError<"LiveList503", LiveList503>, R>;
  }
  /**
* Subscribe to live Secret Santa List status updates via SSE
*/
readonly "liveListSse": (id: (typeof LiveListPathParams.Encoded)["id"]) => Stream.Stream<{ readonly event: string; readonly id: string | undefined; readonly data: LiveList200Sse }, E | HttpClientError.HttpClientError | SchemaError | Sse.Retry | Sse.SseError, R | typeof LiveList200Sse.DecodingServices>
  /**
* Add a Participant to a Secret Santa List
*/
readonly "createParticipant": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof CreateParticipantPathParams.Encoded)["id"], options: { readonly payload: typeof CreateParticipantRequestJson.Encoded; readonly config: Config }): Effect.Effect<WithOptionalResponse<CreateParticipant201, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"CreateParticipant400", CreateParticipant400> | SecretSantaApiClientError<"CreateParticipant401", CreateParticipant401> | SecretSantaApiClientError<"CreateParticipant404", CreateParticipant404> | SecretSantaApiClientError<"CreateParticipant409", CreateParticipant409> | SecretSantaApiClientError<"CreateParticipant422", CreateParticipant422> | SecretSantaApiClientError<"CreateParticipant429", CreateParticipant429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof CreateParticipantPathParams.Encoded)["id"], options: { readonly payload: typeof CreateParticipantRequestJson.Encoded; readonly config?: Config | undefined }): Effect.Effect<WithOptionalResponse<CreateParticipant201, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"CreateParticipant400", CreateParticipant400> | SecretSantaApiClientError<"CreateParticipant401", CreateParticipant401> | SecretSantaApiClientError<"CreateParticipant404", CreateParticipant404> | SecretSantaApiClientError<"CreateParticipant409", CreateParticipant409> | SecretSantaApiClientError<"CreateParticipant422", CreateParticipant422> | SecretSantaApiClientError<"CreateParticipant429", CreateParticipant429>, R>;
  }
  /**
* Remove a Participant from a Secret Santa List
*/
readonly "deleteParticipant": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof DeleteParticipantPathParams.Encoded)["id"], participantId: (typeof DeleteParticipantPathParams.Encoded)["participantId"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<DeleteParticipant200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"DeleteParticipant401", DeleteParticipant401> | SecretSantaApiClientError<"DeleteParticipant404", DeleteParticipant404> | SecretSantaApiClientError<"DeleteParticipant409", DeleteParticipant409> | SecretSantaApiClientError<"DeleteParticipant422", DeleteParticipant422> | SecretSantaApiClientError<"DeleteParticipant429", DeleteParticipant429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof DeleteParticipantPathParams.Encoded)["id"], participantId: (typeof DeleteParticipantPathParams.Encoded)["participantId"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<DeleteParticipant200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"DeleteParticipant401", DeleteParticipant401> | SecretSantaApiClientError<"DeleteParticipant404", DeleteParticipant404> | SecretSantaApiClientError<"DeleteParticipant409", DeleteParticipant409> | SecretSantaApiClientError<"DeleteParticipant422", DeleteParticipant422> | SecretSantaApiClientError<"DeleteParticipant429", DeleteParticipant429>, R>;
  }
  /**
* Update a Participant on a Secret Santa List
*/
readonly "updateParticipant": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof UpdateParticipantPathParams.Encoded)["id"], participantId: (typeof UpdateParticipantPathParams.Encoded)["participantId"], options: { readonly payload: typeof UpdateParticipantRequestJson.Encoded; readonly config: Config }): Effect.Effect<WithOptionalResponse<UpdateParticipant200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"UpdateParticipant400", UpdateParticipant400> | SecretSantaApiClientError<"UpdateParticipant401", UpdateParticipant401> | SecretSantaApiClientError<"UpdateParticipant404", UpdateParticipant404> | SecretSantaApiClientError<"UpdateParticipant409", UpdateParticipant409> | SecretSantaApiClientError<"UpdateParticipant422", UpdateParticipant422> | SecretSantaApiClientError<"UpdateParticipant429", UpdateParticipant429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof UpdateParticipantPathParams.Encoded)["id"], participantId: (typeof UpdateParticipantPathParams.Encoded)["participantId"], options: { readonly payload: typeof UpdateParticipantRequestJson.Encoded; readonly config?: Config | undefined }): Effect.Effect<WithOptionalResponse<UpdateParticipant200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"UpdateParticipant400", UpdateParticipant400> | SecretSantaApiClientError<"UpdateParticipant401", UpdateParticipant401> | SecretSantaApiClientError<"UpdateParticipant404", UpdateParticipant404> | SecretSantaApiClientError<"UpdateParticipant409", UpdateParticipant409> | SecretSantaApiClientError<"UpdateParticipant422", UpdateParticipant422> | SecretSantaApiClientError<"UpdateParticipant429", UpdateParticipant429>, R>;
  }
  /**
* Resend a Participant's current Reveal Link email
*/
readonly "resendParticipantEmail": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof ResendParticipantEmailPathParams.Encoded)["id"], participantId: (typeof ResendParticipantEmailPathParams.Encoded)["participantId"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<ResendParticipantEmail200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"ResendParticipantEmail401", ResendParticipantEmail401> | SecretSantaApiClientError<"ResendParticipantEmail404", ResendParticipantEmail404> | SecretSantaApiClientError<"ResendParticipantEmail409", ResendParticipantEmail409> | SecretSantaApiClientError<"ResendParticipantEmail422", ResendParticipantEmail422> | SecretSantaApiClientError<"ResendParticipantEmail429", ResendParticipantEmail429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof ResendParticipantEmailPathParams.Encoded)["id"], participantId: (typeof ResendParticipantEmailPathParams.Encoded)["participantId"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<ResendParticipantEmail200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"ResendParticipantEmail401", ResendParticipantEmail401> | SecretSantaApiClientError<"ResendParticipantEmail404", ResendParticipantEmail404> | SecretSantaApiClientError<"ResendParticipantEmail409", ResendParticipantEmail409> | SecretSantaApiClientError<"ResendParticipantEmail422", ResendParticipantEmail422> | SecretSantaApiClientError<"ResendParticipantEmail429", ResendParticipantEmail429>, R>;
  }
  /**
* Get a Participant's private Reveal Link URL (Organizer only)
*/
readonly "getParticipantRevealLink": {
    <Config extends OperationConfig | undefined = undefined>(id: (typeof GetParticipantRevealLinkPathParams.Encoded)["id"], participantId: (typeof GetParticipantRevealLinkPathParams.Encoded)["participantId"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<GetParticipantRevealLink200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"GetParticipantRevealLink401", GetParticipantRevealLink401> | SecretSantaApiClientError<"GetParticipantRevealLink404", GetParticipantRevealLink404> | SecretSantaApiClientError<"GetParticipantRevealLink409", GetParticipantRevealLink409> | SecretSantaApiClientError<"GetParticipantRevealLink422", GetParticipantRevealLink422> | SecretSantaApiClientError<"GetParticipantRevealLink429", GetParticipantRevealLink429>, R>;
    <Config extends OperationConfig | undefined = undefined>(id: (typeof GetParticipantRevealLinkPathParams.Encoded)["id"], participantId: (typeof GetParticipantRevealLinkPathParams.Encoded)["participantId"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<GetParticipantRevealLink200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"GetParticipantRevealLink401", GetParticipantRevealLink401> | SecretSantaApiClientError<"GetParticipantRevealLink404", GetParticipantRevealLink404> | SecretSantaApiClientError<"GetParticipantRevealLink409", GetParticipantRevealLink409> | SecretSantaApiClientError<"GetParticipantRevealLink422", GetParticipantRevealLink422> | SecretSantaApiClientError<"GetParticipantRevealLink429", GetParticipantRevealLink429>, R>;
  }
  /**
* Fetch non-spoiler Reveal Link metadata (never mutates revealed state)
*/
readonly "getReveal": {
    <Config extends OperationConfig | undefined = undefined>(token: (typeof GetRevealPathParams.Encoded)["token"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<GetReveal200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"GetReveal404", GetReveal404> | SecretSantaApiClientError<"GetReveal422", GetReveal422> | SecretSantaApiClientError<"GetReveal429", GetReveal429>, R>;
    <Config extends OperationConfig | undefined = undefined>(token: (typeof GetRevealPathParams.Encoded)["token"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<GetReveal200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"GetReveal404", GetReveal404> | SecretSantaApiClientError<"GetReveal422", GetReveal422> | SecretSantaApiClientError<"GetReveal429", GetReveal429>, R>;
  }
  /**
* Explicitly unwrap a Reveal Link and reveal the assigned recipient
*/
readonly "unwrapReveal": {
    <Config extends OperationConfig | undefined = undefined>(token: (typeof UnwrapRevealPathParams.Encoded)["token"], options: { readonly config: Config }): Effect.Effect<WithOptionalResponse<UnwrapReveal200, Config>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"UnwrapReveal404", UnwrapReveal404> | SecretSantaApiClientError<"UnwrapReveal422", UnwrapReveal422> | SecretSantaApiClientError<"UnwrapReveal429", UnwrapReveal429>, R>;
    <Config extends OperationConfig | undefined = undefined>(token: (typeof UnwrapRevealPathParams.Encoded)["token"], options: { readonly config?: Config | undefined } | undefined): Effect.Effect<WithOptionalResponse<UnwrapReveal200, Config | undefined>, E | HttpClientError.HttpClientError | SchemaError | SecretSantaApiClientError<"UnwrapReveal404", UnwrapReveal404> | SecretSantaApiClientError<"UnwrapReveal422", UnwrapReveal422> | SecretSantaApiClientError<"UnwrapReveal429", UnwrapReveal429>, R>;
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

