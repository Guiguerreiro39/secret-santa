import * as TestFiles from "@effect/ui/html/testing/TestFiles";
import * as TestGlobalEvents from "@effect/ui/html/testing/TestGlobalEvents";
import * as TestMediaQueries from "@effect/ui/html/testing/TestMediaQueries";
import * as Router from "@effect/ui/Router";
import * as TestHost from "@effect/ui/testing/TestHost";
import { Toaster } from "@effect/ui-kit/Toaster";
import * as Layer from "effect/Layer";
import { ApiClient } from "#shared/api/client";
import { ApiHttpClient } from "#shared/api/http-client";
import { ListLiveStream } from "#shared/api/list-live";
import {
  UnauthorizedHandler,
  type UnauthorizedHandlerShape,
} from "#shared/api/unauthorized-handler";
import { ClientConfig, type ClientEnvRecord } from "#shared/config/client";
import { type ClipboardMemoryHandle, ClipboardService } from "#shared/lib/clipboard";
import { type RecentListEntry, RecentListsStorage } from "#shared/lib/recent-lists";
import { ThemeStorage, type ThemeStorageMemoryOptions } from "#shared/lib/theme";
import { AppRoute } from "#shared/routing/routes";
import { ThemeProviderLayer } from "#shared/ui/theme-provider";
import { makeTestHttpClient, type TestHttpClientHandle, type TestHttpRoutes } from "./http.ts";
import {
  makeTestErrorReporter,
  makeTestSessionTelemetry,
  type TestErrorReporterHandle,
  type TestSessionTelemetryHandle,
} from "./observability.ts";

export interface AppTestLayerOptions {
  readonly url?: string | undefined;
  readonly clientEnv?: ClientEnvRecord | undefined;
  readonly theme?: ThemeStorageMemoryOptions | undefined;
  readonly recentLists?: ReadonlyArray<RecentListEntry> | undefined;
  readonly clipboard?: ClipboardMemoryHandle | undefined;
  readonly httpRoutes?: TestHttpRoutes | undefined;
  readonly httpClient?: TestHttpClientHandle | undefined;
  readonly liveSse?: boolean | undefined;
  readonly listLive?: Layer.Layer<ListLiveStream> | undefined;
  readonly errorReporter?: TestErrorReporterHandle | undefined;
  readonly sessionTelemetry?: TestSessionTelemetryHandle | undefined;
  readonly onUnauthorized?: UnauthorizedHandlerShape["onUnauthorized"] | undefined;
  readonly flush?: TestHost.Flush | undefined;
}

export function makeAppServicesLayer(options: Omit<AppTestLayerOptions, "flush"> = {}) {
  const clientConfigLayer = ClientConfig.layerFromRecord(options.clientEnv ?? {}).pipe(Layer.orDie);
  const themeStorageLayer = ThemeStorage.layerMemory(options.theme);
  const themeCommandsLayer = ThemeProviderLayer.pipe(Layer.provide(themeStorageLayer));

  const testHttp = options.httpClient ?? makeTestHttpClient(options.httpRoutes ?? {});
  const apiHttpClientLayer = ApiHttpClient.layerClient.pipe(
    Layer.provide(testHttp.httpClientLayer),
    Layer.provide(clientConfigLayer),
  );
  const unauthorizedHandlerLayer =
    options.onUnauthorized !== undefined
      ? UnauthorizedHandler.layer(options.onUnauthorized)
      : UnauthorizedHandler.live;
  const apiClientLayer = ApiClient.layer.pipe(
    Layer.provide(apiHttpClientLayer),
    Layer.provide(unauthorizedHandlerLayer),
  );
  const listLiveLayer =
    options.listLive ??
    (options.liveSse
      ? ListLiveStream.layerWithOptions({ jitter: false }).pipe(
          Layer.provide(apiHttpClientLayer),
          Layer.provide(unauthorizedHandlerLayer),
        )
      : ListLiveStream.layerNoop);
  const errorReporter = options.errorReporter ?? makeTestErrorReporter();
  const sessionTelemetry = options.sessionTelemetry ?? makeTestSessionTelemetry();

  const recentListsLayer = RecentListsStorage.layerMemory(options.recentLists);
  const clipboardLayer = options.clipboard?.layer ?? ClipboardService.layerMemory();

  return Layer.mergeAll(
    Router.memory({ routes: AppRoute, url: options.url ?? "/" }),
    clientConfigLayer,
    themeStorageLayer,
    themeCommandsLayer,
    recentListsLayer,
    clipboardLayer,
    Toaster.layer,
    testHttp.httpClientLayer,
    testHttp.recorderLayer,
    unauthorizedHandlerLayer,
    apiHttpClientLayer,
    apiClientLayer,
    listLiveLayer,
    errorReporter.layer,
    sessionTelemetry.layer,
  );
}

export function makeCaseHostLayer(flush?: TestHost.Flush) {
  return Layer.mergeAll(TestMediaQueries.layer, TestGlobalEvents.layer, TestFiles.layer).pipe(
    Layer.provideMerge(TestHost.layer(flush !== undefined ? { flush } : undefined)),
  );
}

export function makeAppTestLayer(options: AppTestLayerOptions = {}) {
  return Layer.mergeAll(
    makeAppServicesLayer(options),
    TestMediaQueries.layer,
    TestGlobalEvents.layer,
    TestFiles.layer,
  ).pipe(
    Layer.provideMerge(
      TestHost.layer(options.flush !== undefined ? { flush: options.flush } : undefined),
    ),
  );
}
