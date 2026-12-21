import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import { AppRoute } from "#shared/routing/routes";

describe("shared/routing/routes", () => {
  it("resolves Secret Santa routes: /, /lists/:id, /reveal/:token, and /*", () => {
    const home = AppRoute.resolve("/");
    expect(Option.isSome(home)).toBe(true);
    if (Option.isSome(home)) {
      expect(home.value.route._tag).toBe("Home");
      expect(home.value.notFound).toBe(false);
    }

    const listDetail = AppRoute.resolve("/lists/550e8400-e29b-41d4-a716-446655440000");
    expect(Option.isSome(listDetail)).toBe(true);
    if (Option.isSome(listDetail)) {
      expect(listDetail.value.route._tag).toBe("ListDetail");
      if (listDetail.value.route._tag === "ListDetail") {
        expect(listDetail.value.route.params.id).toBe("550e8400-e29b-41d4-a716-446655440000");
      }
    }

    const reveal = AppRoute.resolve("/reveal/tok-secret-santa-123");
    expect(Option.isSome(reveal)).toBe(true);
    if (Option.isSome(reveal)) {
      expect(reveal.value.route._tag).toBe("Reveal");
      if (reveal.value.route._tag === "Reveal") {
        expect(reveal.value.route.params.token).toBe("tok-secret-santa-123");
      }
    }

    const unknown = AppRoute.resolve("/does-not-exist/nested");
    expect(Option.isSome(unknown)).toBe(true);
    if (Option.isSome(unknown)) {
      expect(unknown.value.route._tag).toBe("NotFound");
      expect(unknown.value.notFound).toBe(true);
    }
  });

  it("prints typed hrefs for all Secret Santa routes", () => {
    expect(AppRoute.Home.href()).toBe("/");
    expect(AppRoute.ListDetail.href({ params: { id: "list-42" } })).toBe("/lists/list-42");
    expect(AppRoute.Reveal.href({ params: { token: "gift-token" } })).toBe("/reveal/gift-token");
  });
});
