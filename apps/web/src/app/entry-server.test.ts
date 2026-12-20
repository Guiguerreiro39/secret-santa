import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as Html from "@effect/ui/html/Html";
import * as HtmlHead from "@effect/ui/html/HtmlHead";
import * as HtmlServer from "@effect/ui/html/HtmlServer";
import * as MessageLog from "@effect/ui/MessageLog";
import * as Router from "@effect/ui/Router";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as HttpRouter from "effect/http/HttpRouter";
import * as Layer from "effect/Layer";
import * as Metric from "effect/Metric";
import * as Schema from "effect/Schema";
import { AppProps } from "#app/app";
import { makeAppServerRouter, normalizeDevToolsLogUrl } from "#app/entry-server";
import { ServerConfig } from "#shared/config/server";
import {
  SSR_RENDER_DURATION_METRIC_NAME,
  SSR_RESPONSE_STATUS_METRIC_NAME,
} from "#shared/observability/metrics";
import { AppRoute } from "#shared/routing/routes";
import { makeTestHttpClient, type TestHttpRoutes } from "#test/fakes/http";
import { makeTestErrorReporter } from "#test/fakes/observability";

const TEST_HTML_TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
  </head>
  <body>
    <div id="app"><!--app-html--></div>
  </body>
</html>`;

function buildWebHandler(routes: TestHttpRoutes = {}) {
  const fakeHttp = makeTestHttpClient(routes);
  const routerLayer = makeAppServerRouter({
    renderDocument: (rendered) => HtmlServer.document(TEST_HTML_TEMPLATE, rendered),
  }).pipe(Layer.provide(ServerConfig.layerFromRecord({})), Layer.provide(fakeHttp.httpClientLayer));
  return { fakeHttp, ...HttpRouter.toWebHandler(routerLayer) };
}

describe("makeAppServerRouter (SSR & status contracts)", () => {
  it.live(
    "serves untraced GET /health, 200 festive SSR landing, X-Robots-Tag on /reveal/:token, and 404 NotFound",
    () =>
      Effect.gen(function* () {
        const { handler, dispose } = buildWebHandler();

        try {
          const healthRes = yield* Effect.promise(() =>
            handler(new Request("http://localhost:3000/health")),
          );
          expect(healthRes.status).toBe(200);
          expect(healthRes.headers.get("cache-control")).toBe(
            "no-cache, no-store, must-revalidate",
          );

          const homeRes = yield* Effect.promise(() =>
            handler(new Request("http://localhost:3000/")),
          );
          expect(homeRes.status).toBe(200);
          expect(homeRes.headers.get("cache-control")).toBe("private, no-store");
          const homeHtml = yield* Effect.promise(() => homeRes.text());
          expect(homeHtml).toContain("Cozy Family Secret Santa");

          const revealRes = yield* Effect.promise(() =>
            handler(new Request("http://localhost:3000/reveal/sample-token")),
          );
          expect(revealRes.status).toBe(200);
          expect(revealRes.headers.get("x-robots-tag")).toBe("noindex, nofollow");

          const reqId = "req-test-404-trace";
          const notFoundRes = yield* Effect.promise(() =>
            handler(
              new Request("http://localhost:3000/unknown-path", {
                headers: { "x-request-id": reqId },
              }),
            ),
          );
          expect(notFoundRes.status).toBe(404);
          expect(notFoundRes.headers.get("content-type")).toContain("text/html");
          expect(notFoundRes.headers.get("cache-control")).toBe("private, no-store");
          expect(notFoundRes.headers.get("x-request-id")).toBe(reqId);
          const notFoundHtml = yield* Effect.promise(() => notFoundRes.text());
          expect(notFoundHtml).toContain("Lost in a Snowdrift");
        } finally {
          yield* Effect.promise(() => dispose());
        }
      }),
  );

  it.live(
    "returns HTTP 500 and reports to ErrorReporter whenever rendered.failures.length > 0, and records SSR histograms",
    () =>
      Effect.gen(function* () {
        const errorReporter = makeTestErrorReporter({ mergeWithExisting: false });
        const CrashingSsrChild = Html.component({
          name: "CrashingSsrChild",
          model: Schema.Null,
          message: Schema.Never,
        }).make({
          init: () => {
            throw new Error("SSR defect inside child init");
          },
          update: ($) => $.model,
          view: (h) => h.div.children("never"),
        });

        const CrashingSsrApp = Html.component({
          name: "CrashingSsrApp",
          props: AppProps,
          model: Schema.Null,
          message: Schema.Never,
        }).make({
          init: () => null,
          update: ($) => $.model,
          view: (h) =>
            h.div.children(
              CrashingSsrChild(h, {
                fallback: () => h.div.children("Degraded SSR shell"),
              }),
            ),
        });

        const fakeHttp = makeTestHttpClient({});
        const routerLayer = makeAppServerRouter({
          renderDocument: (rendered) => HtmlServer.document(TEST_HTML_TEMPLATE, rendered),
          renderTree: ({ budget }) =>
            HtmlServer.renderToHtml(CrashingSsrApp, Router.props(AppRoute), {
              budget,
              includeProps: true,
            }),
        }).pipe(
          Layer.provideMerge(errorReporter.layer),
          Layer.provide(ServerConfig.layerFromRecord({})),
          Layer.provide(fakeHttp.httpClientLayer),
        );
        const { handler, dispose } = HttpRouter.toWebHandler(routerLayer);

        try {
          const res = yield* Effect.promise(() =>
            handler(
              new Request("http://localhost:3000/", {
                headers: { "x-request-id": "req-ssr-500" },
              }),
            ),
          );
          expect(res.status).toBe(500);
          expect(res.headers.get("content-type")).toContain("text/html");
          expect(res.headers.get("x-request-id")).toBe("req-ssr-500");

          const reports = errorReporter.reports();
          expect(reports.length).toBeGreaterThanOrEqual(1);
          expect(
            reports.some((r) => r.error.message.includes("SSR defect inside child init")),
          ).toBe(true);

          const snapshots = yield* Metric.snapshot;
          const durationMetric = snapshots.find(
            (s) =>
              s.id === SSR_RENDER_DURATION_METRIC_NAME &&
              s.attributes?.route === "Home" &&
              s.attributes?.status === "500",
          );
          const statusMetric = snapshots.find(
            (s) =>
              s.id === SSR_RESPONSE_STATUS_METRIC_NAME &&
              s.attributes?.route === "Home" &&
              s.attributes?.status === "500",
          );
          expect(durationMetric).toBeDefined();
          expect(statusMetric).toBeDefined();
        } finally {
          yield* Effect.promise(() => dispose());
        }
      }),
  );

  it.live(
    "normalizes DEVTOOLS_LOG_URL and activates MessageLog.socket for SSR only when configured",
    () =>
      Effect.gen(function* () {
        expect(normalizeDevToolsLogUrl("ws://127.0.0.1:4774")).toBe("ws://127.0.0.1:4774/log");
        expect(normalizeDevToolsLogUrl("http://127.0.0.1:4774")).toBe("ws://127.0.0.1:4774/log");

        const observedFlags: Array<boolean> = [];
        const probeTree = Effect.fnUntraced(function* () {
          const log = yield* MessageLog.MessageLog;
          observedFlags.push(log.enabled);
          return {
            html: "<div>ok</div>",
            state: {},
            model: undefined,
            failures: [],
            head: "",
            htmlAttributes: "",
            bodyAttributes: "",
          } satisfies HtmlServer.Rendered<unknown>;
        });

        const fakeHttp = makeTestHttpClient({});

        const withoutLog = HttpRouter.toWebHandler(
          makeAppServerRouter({
            renderDocument: (rendered) => HtmlServer.document(TEST_HTML_TEMPLATE, rendered),
            renderTree: probeTree,
          }).pipe(
            Layer.provide(ServerConfig.layerFromRecord({})),
            Layer.provide(fakeHttp.httpClientLayer),
          ),
        );
        try {
          const res = yield* Effect.promise(() =>
            withoutLog.handler(new Request("http://localhost:3000/")),
          );
          expect(res.status).toBe(200);
        } finally {
          yield* Effect.promise(() => withoutLog.dispose());
        }

        const withLog = HttpRouter.toWebHandler(
          makeAppServerRouter({
            renderDocument: (rendered) => HtmlServer.document(TEST_HTML_TEMPLATE, rendered),
            renderTree: probeTree,
          }).pipe(
            Layer.provide(
              ServerConfig.layerFromRecord({ DEVTOOLS_LOG_URL: "ws://127.0.0.1:4774" }),
            ),
            Layer.provide(fakeHttp.httpClientLayer),
          ),
        );
        try {
          const res = yield* Effect.promise(() =>
            withLog.handler(new Request("http://localhost:3000/")),
          );
          expect(res.status).toBe(200);
        } finally {
          yield* Effect.promise(() => withLog.dispose());
        }

        expect(observedFlags).toEqual([false, true]);
      }),
  );

  it.live(
    "renders root index.html via HtmlServer.document with Fraunces + Nunito fonts, single <title>, and color-scheme meta",
    () =>
      Effect.gen(function* () {
        const realIndexHtml = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
        const fakeHttp = makeTestHttpClient({});
        const routerLayer = makeAppServerRouter({
          renderDocument: (rendered) => HtmlServer.document(realIndexHtml, rendered),
        }).pipe(
          Layer.provide(ServerConfig.layerFromRecord({})),
          Layer.provide(fakeHttp.httpClientLayer),
        );
        const { handler, dispose } = HttpRouter.toWebHandler(routerLayer);

        try {
          const res = yield* Effect.promise(() => handler(new Request("http://localhost:3000/")));
          expect(res.status).toBe(200);
          const html = yield* Effect.promise(() => res.text());

          expect(html).toContain("family=Fraunces");
          expect(html).toContain("family=Nunito");
          expect(html).toContain("family=JetBrains+Mono");
          expect(html).toContain('setAttribute("data-theme", "north-pole")');

          const titleMatches = html.match(/<title\b[^>]*>[\s\S]*?<\/title>/gi) ?? [];
          expect(titleMatches).toHaveLength(1);
          expect(titleMatches[0]).toContain("Family Secret Santa Workshop · Secret Santa");
          expect(titleMatches[0]).toContain(HtmlHead.marker);

          const colorSchemeMatches = html.match(/<meta\b[^>]*name="color-scheme"[^>]*>/gi) ?? [];
          expect(colorSchemeMatches).toHaveLength(1);
          expect(colorSchemeMatches[0]).toContain('content="light dark"');
          expect(colorSchemeMatches[0]).toContain(HtmlHead.marker);
        } finally {
          yield* Effect.promise(() => dispose());
        }
      }),
  );
});
