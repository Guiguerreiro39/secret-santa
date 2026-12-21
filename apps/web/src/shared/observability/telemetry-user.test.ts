import { describe, expect, it } from "@effect/vitest";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as ErrorReporter from "effect/ErrorReporter";
import * as Layer from "effect/Layer";
import { BadRequestError, InternalServerError } from "#shared/api/errors";
import {
  SessionTelemetry,
  type TelemetryUser,
  toTelemetryUser,
} from "#shared/observability/telemetry-user";
import {
  makeTestErrorReporter,
  makeTestSessionTelemetry,
  TestErrorReporter,
  TestSessionTelemetry,
} from "#test/fakes/observability";

describe("shared/observability/telemetry-user", () => {
  it("normalizes actor objects to strictly non-PII TelemetryUser { id, role } | null (never email)", () => {
    expect(toTelemetryUser(null)).toBeNull();
    expect(toTelemetryUser(undefined)).toBeNull();

    const organizerTelemetry = toTelemetryUser({
      id: "list_northpole_1",
      role: "organizer",
      email: "organizer@secret.example",
      name: "Santa",
    } as { readonly id: string; readonly role: string });

    expect(organizerTelemetry).toEqual({ id: "list_northpole_1", role: "organizer" });
    expect(Object.keys(organizerTelemetry ?? {})).toEqual(["id", "role"]);
    expect(JSON.stringify(organizerTelemetry)).not.toContain("organizer@secret.example");

    const unknownRoleTelemetry = toTelemetryUser({
      id: "actor_1",
      role: "unknown-role",
    });
    expect(unknownRoleTelemetry).toEqual({ id: "actor_1", role: "unknown" });

    const missingRoleTelemetry = toTelemetryUser({
      id: "actor_2",
      role: null,
    });
    expect(missingRoleTelemetry).toEqual({ id: "actor_2", role: "unknown" });
  });

  it.effect("SessionTelemetry.layerNoop returns null and ignores setUser updates", () =>
    Effect.gen(function* () {
      const telemetry = yield* SessionTelemetry;
      expect(yield* telemetry.getUser()).toBeNull();
      expect(telemetry.getUserSync()).toBeNull();

      const observed: Array<TelemetryUser> = [];
      const unsubscribe = yield* telemetry.subscribe((user) => {
        observed.push(user);
      });

      yield* telemetry.setUser({ id: "list-1", role: "organizer" });
      expect(yield* telemetry.getUser()).toBeNull();
      expect(observed).toEqual([]);
      unsubscribe();
    }).pipe(Effect.provide(SessionTelemetry.layerNoop)),
  );

  it.effect(
    "SessionTelemetry.live stores non-PII actor, deduplicates updates, and notifies subscribers",
    () =>
      Effect.gen(function* () {
        const telemetry = yield* SessionTelemetry;
        const observed: Array<TelemetryUser> = [];
        const unsubscribe = yield* telemetry.subscribe((user) => {
          observed.push(user);
        });

        yield* telemetry.setUser({ id: "list-1", role: "organizer" });
        yield* telemetry.setUser({ id: "list-1", role: "organizer" });
        yield* telemetry.setUser({ id: "part-2", role: "participant" });
        yield* telemetry.setUser(null);
        yield* telemetry.setUser(null);

        expect(yield* telemetry.getUser()).toBeNull();
        expect(observed).toEqual([
          { id: "list-1", role: "organizer" },
          { id: "part-2", role: "participant" },
          null,
        ]);

        unsubscribe();
        yield* telemetry.setUser({ id: "list-3", role: "organizer" });
        expect(observed).toHaveLength(3);
        expect(telemetry.getUserSync()).toEqual({ id: "list-3", role: "organizer" });
      }).pipe(Effect.provide(SessionTelemetry.live)),
  );

  it.effect(
    "makeTestSessionTelemetry and makeTestErrorReporter record transitions and Defect reports",
    () =>
      Effect.gen(function* () {
        const telemetryFake = yield* TestSessionTelemetry;
        const telemetry = yield* SessionTelemetry;
        const errorReporterFake = yield* TestErrorReporter;

        yield* telemetry.setUser({ id: "list_1", role: "organizer" });
        yield* telemetry.setUser(null);

        expect(telemetryFake.history()).toEqual([{ id: "list_1", role: "organizer" }, null]);
        expect(telemetryFake.current()).toBeNull();

        const ignored400 = new BadRequestError({
          status: 400,
          code: "BAD_REQUEST",
          message: "Bad input",
          requestId: "req-400",
        });
        const defect500 = new InternalServerError({
          status: 500,
          code: "INTERNAL_SERVER_ERROR",
          message: "Boom",
          requestId: "req-500",
        });

        yield* ErrorReporter.report(Cause.fail(ignored400));
        yield* ErrorReporter.report(Cause.interrupt(1));
        yield* ErrorReporter.report(Cause.fail(defect500));
        yield* ErrorReporter.report(Cause.fail(defect500));

        const reports = errorReporterFake.reports();
        expect(reports).toHaveLength(1);
        expect(reports[0]?.severity).toBe("Error");
        expect(reports[0]?.attributes).toMatchObject({
          status: 500,
          code: "INTERNAL_SERVER_ERROR",
          requestId: "req-500",
        });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(makeTestSessionTelemetry().layer, makeTestErrorReporter().layer),
        ),
      ),
  );
});
