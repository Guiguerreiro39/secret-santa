import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as ErrorReporter from "effect/ErrorReporter";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Schema from "effect/Schema";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  getNextCursorParam,
  InternalServerError,
  isInvalidCursorError,
  NotFoundError,
  normalizeClientFailure,
  normalizeHttpResponseError,
  normalizeStatusError,
  PayloadTooLargeError,
  RateLimitedError,
  SchemaDecodeError,
  ServiceUnavailableError,
  UnauthorizedError,
  UnknownError,
  UnsupportedMediaTypeError,
  ValidationError,
} from "#shared/api/errors";
import { SecretSantaApiClientError } from "#shared/api/generated/client";

describe("shared/api/errors", () => {
  describe("status-specific Schema.TaggedError taxonomy and ErrorReporter annotations", () => {
    it("maps all 11 HTTP status codes with Hono error envelopes and marks 4xx ignored vs 5xx Error severity", () => {
      const cases = [
        [400, BadRequestError, "BadRequestError", true],
        [401, UnauthorizedError, "UnauthorizedError", true],
        [403, ForbiddenError, "ForbiddenError", true],
        [404, NotFoundError, "NotFoundError", true],
        [409, ConflictError, "ConflictError", true],
        [413, PayloadTooLargeError, "PayloadTooLargeError", true],
        [415, UnsupportedMediaTypeError, "UnsupportedMediaTypeError", true],
        [422, ValidationError, "ValidationError", true],
        [429, RateLimitedError, "RateLimitedError", true],
        [500, InternalServerError, "InternalServerError", false],
        [503, ServiceUnavailableError, "ServiceUnavailableError", false],
      ] as const;

      for (const [status, ErrorClass, tag, ignored] of cases) {
        const err = normalizeStatusError({
          status,
          body: {
            error: {
              code: `CODE_${status}`,
              message: `Message for ${status}`,
              requestId: `req-body-${status}`,
            },
          },
        });

        expect(err).toBeInstanceOf(ErrorClass);
        expect(err._tag).toBe(tag);
        expect(err.status).toBe(status);
        expect(err.code).toBe(`CODE_${status}`);
        expect(err.message).toBe(`Message for ${status}`);
        expect(err.requestId).toBe(`req-body-${status}`);
        expect(ErrorReporter.isIgnored(err)).toBe(ignored);

        if (!ignored) {
          expect(ErrorReporter.getSeverity(err)).toBe("Error");
          expect(err[ErrorReporter.attributes]).toMatchObject({
            status,
            code: `CODE_${status}`,
            requestId: `req-body-${status}`,
          });
        }
      }
    });

    it("round-trips Schema.TaggedError instances through Schema encode/decode for SSR hydration", () => {
      const original = new ValidationError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        requestId: "req-422",
        issues: [{ code: "too_small", path: ["name"], message: "Required" }],
      });

      const encoded = Schema.encodeUnknownSync(ValidationError)(original);
      const decoded = Schema.decodeUnknownSync(ValidationError)(encoded);

      expect(decoded).toBeInstanceOf(ValidationError);
      expect(decoded.issues).toEqual([{ code: "too_small", path: ["name"], message: "Required" }]);
      expect(ErrorReporter.isIgnored(decoded)).toBe(true);
    });
  });

  describe("envelope decoding and requestId resolution priority", () => {
    it("decodes GET /ready 503 payload and preserves full checks object on ServiceUnavailableError.data", () => {
      const readyPayload = {
        status: "unhealthy",
        timestamp: "2026-12-20T00:00:00.000Z",
        checks: {
          db: { status: "error", message: "connection refused" },
          redis: { status: "ok", latencyMs: 3 },
        },
      };

      const err = normalizeStatusError({
        status: 503,
        body: readyPayload,
        requestHeaders: { "x-request-id": "req-ready-1" },
      });

      expect(err).toBeInstanceOf(ServiceUnavailableError);
      if (err._tag === "ServiceUnavailableError") {
        expect(err.code).toBe("SERVICE_UNAVAILABLE");
        expect(err.requestId).toBe("req-ready-1");
        expect(err.data).toEqual(readyPayload);
      }
    });

    it("resolves requestId in strict priority: body.error.requestId -> response X-Request-Id -> outbound X-Request-Id -> unknown", () => {
      const fromBody = normalizeStatusError({
        status: 400,
        body: { error: { code: "BAD", message: "m", requestId: "from-body" } },
        responseHeaders: { "x-request-id": "from-response" },
        requestHeaders: { "x-request-id": "from-request" },
      });
      expect(fromBody.requestId).toBe("from-body");

      const fromResponse = normalizeStatusError({
        status: 400,
        body: { message: "flat error" },
        responseHeaders: { "x-request-id": "from-response" },
        requestHeaders: { "x-request-id": "from-request" },
      });
      expect(fromResponse.requestId).toBe("from-response");

      const fromRequest = normalizeStatusError({
        status: 400,
        body: { message: "flat error" },
        requestHeaders: { "x-request-id": "from-request" },
      });
      expect(fromRequest.requestId).toBe("from-request");

      const fallback = normalizeStatusError({
        status: 400,
        body: { message: "flat error" },
      });
      expect(fallback.requestId).toBe("unknown");
    });

    it("extracts 422 validation issues from details array", () => {
      const err = normalizeStatusError({
        status: 422,
        body: {
          error: {
            code: "VALIDATION_ERROR",
            message: "Validation failed",
            requestId: "req-val",
            details: [
              {
                code: "too_small",
                path: ["name"],
                message: "String must contain at least 1 character(s)",
              },
              { code: "invalid_type", path: ["items", 0], message: "Expected string" },
              "ignored-primitive",
            ],
          },
        },
      });

      expect(err).toBeInstanceOf(ValidationError);
      if (err._tag === "ValidationError") {
        expect(err.issues).toEqual([
          {
            code: "too_small",
            path: ["name"],
            message: "String must contain at least 1 character(s)",
          },
          { code: "invalid_type", path: ["items", 0], message: "Expected string" },
        ]);
      }
    });
  });

  describe("normalizeClientFailure and normalizeHttpResponseError", () => {
    it.effect("normalizes SecretSantaApiClientError using response status and payload", () =>
      Effect.gen(function* () {
        const request = HttpClientRequest.get("/api/v1/lists/1").pipe(
          HttpClientRequest.setHeader("x-request-id", "req-outbound-openapigen"),
        );
        const response = HttpClientResponse.fromWeb(
          request,
          new Response(null, {
            status: 403,
            headers: { "x-request-id": "req-resp-403" },
          }),
        );
        const clientError = SecretSantaApiClientError(
          "GetList403",
          {
            error: {
              code: "FORBIDDEN",
              message: "Insufficient permissions",
              requestId: "req-body-403",
            },
          },
          response,
        );

        const normalized = yield* normalizeClientFailure(clientError, "/api/v1/lists/1");
        expect(normalized).toBeInstanceOf(ForbiddenError);
        expect(normalized._tag).toBe("ForbiddenError");
        if (normalized._tag === "ForbiddenError") {
          expect(normalized.requestId).toBe("req-body-403");
          expect(normalized.code).toBe("FORBIDDEN");
        }
      }),
    );

    it.effect("normalizes HttpClientError StatusCodeError, TransportError, and SchemaError", () =>
      Effect.gen(function* () {
        const request = HttpClientRequest.get("/api/v1/lists/1").pipe(
          HttpClientRequest.setHeader("x-request-id", "req-out-500"),
        );
        const response = HttpClientResponse.fromWeb(
          request,
          new Response(
            JSON.stringify({
              error: {
                code: "INTERNAL_SERVER_ERROR",
                message: "Database crashed",
                requestId: "req-srv-500",
              },
            }),
            { status: 500, headers: { "content-type": "application/json" } },
          ),
        );
        const statusErr = new HttpClientError.HttpClientError({
          reason: new HttpClientError.StatusCodeError({ request, response }),
        });

        const normalized = yield* normalizeClientFailure(statusErr, "/api/v1/lists/1");
        expect(normalized).toBeInstanceOf(InternalServerError);

        const transportErr = new HttpClientError.HttpClientError({
          reason: new HttpClientError.TransportError({
            request,
            cause: new TypeError("fetch failed"),
          }),
        });
        const normalizedNet = yield* normalizeClientFailure(transportErr, "/api/v1/lists/1");
        expect(normalizedNet).toBeInstanceOf(UnknownError);

        const schemaErr = yield* Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))({
          id: 123,
        }).pipe(Effect.flip);
        const normalizedDecode = yield* normalizeClientFailure(schemaErr, "/api/v1/lists/1");
        expect(normalizedDecode).toBeInstanceOf(SchemaDecodeError);
      }),
    );

    it.effect("normalizeHttpResponseError decodes non-2xx responses directly", () =>
      Effect.gen(function* () {
        const request = HttpClientRequest.post("/api/v1/lists/1/unlock").pipe(
          HttpClientRequest.setHeader("x-request-id", "req-unlock-1"),
        );
        const response = HttpClientResponse.fromWeb(
          request,
          new Response(
            JSON.stringify({
              error: {
                code: "LIST_LOCKED",
                message: "Incorrect List Passphrase",
                requestId: "req-unlock-1",
              },
            }),
            {
              status: 401,
              headers: { "content-type": "application/json" },
            },
          ),
        );

        const normalized = yield* normalizeHttpResponseError(response);
        expect(normalized).toBeInstanceOf(UnauthorizedError);
        if (normalized._tag === "UnauthorizedError") {
          expect(normalized.code).toBe("LIST_LOCKED");
          expect(normalized.requestId).toBe("req-unlock-1");
        }
      }),
    );
  });

  describe("pagination helpers", () => {
    it("detects INVALID_CURSOR BadRequestError via isInvalidCursorError", () => {
      const invalidCursor = new BadRequestError({
        status: 400,
        code: "INVALID_CURSOR",
        message: "Cursor expired",
        requestId: "req-1",
      });
      expect(isInvalidCursorError(invalidCursor)).toBe(true);
      expect(isInvalidCursorError(null)).toBe(false);
    });

    it("returns next cursor only when hasMore is true and nextCursor is non-empty", () => {
      expect(getNextCursorParam({ meta: { hasMore: true, nextCursor: "abc123" } })).toBe("abc123");
      expect(
        getNextCursorParam({ meta: { hasMore: false, nextCursor: "abc123" } }),
      ).toBeUndefined();
      expect(getNextCursorParam({})).toBeUndefined();
    });
  });
});
