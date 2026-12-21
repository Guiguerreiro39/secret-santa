import * as Command from "@effect/ui/Command";
import * as Html from "@effect/ui/html/Html";
import * as HtmlHead from "@effect/ui/html/HtmlHead";
import * as HtmlSubscription from "@effect/ui/html/HtmlSubscription";
import * as Subscription from "@effect/ui/Subscription";
import * as UiSchema from "@effect/ui/UiSchema";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import {
  DEFAULT_THEME_MODE,
  DEFAULT_THEME_PRESET,
  ResolvedThemeMode,
  resolveThemeMode,
  ThemeMode,
  ThemePreset,
  ThemeSnapshot,
  ThemeStorage,
} from "#shared/lib/theme";

export const THEME_COLOR_LIGHT = "oklch(0.985 0.008 82)";
export const THEME_COLOR_DARK = "oklch(0.165 0.024 166)";

function computeThemeSwitchPatch(
  model: ThemeProviderModel,
  nextMode: ThemeMode,
  nextSystemDark: boolean,
): { readonly switching: true; readonly switchSeq: number } | null {
  const prevResolved = resolveThemeMode(model.mode, model.systemDark);
  const nextResolved = resolveThemeMode(nextMode, nextSystemDark);
  if (!model.synced || nextResolved === prevResolved) {
    return null;
  }
  return { switching: true, switchSeq: model.switchSeq + 1 };
}

export const ThemeSharedState = Schema.Struct({
  mode: ThemeMode,
  preset: ThemePreset,
  resolved: ResolvedThemeMode,
  synced: Schema.Boolean,
});
export type ThemeSharedState = typeof ThemeSharedState.Type;

export const ThemeProviderModel = Schema.Struct({
  mode: ThemeMode,
  preset: ThemePreset,
  systemDark: Schema.Boolean,
  synced: Schema.Boolean,
  switching: Schema.Boolean,
  switchSeq: Schema.Number,
});
export type ThemeProviderModel = typeof ThemeProviderModel.Type;

export const ThemeProviderMessage = UiSchema.TaggedEnum({
  CompletedReadThemeStorage: { snapshot: ThemeSnapshot },
  ChangedSystemDark: { dark: Schema.Boolean },
  ChangedStorageSnapshot: { snapshot: ThemeSnapshot },
  RequestedSetMode: { mode: ThemeMode },
  RequestedSetPreset: { preset: ThemePreset },
  FinishedThemeSwitch: { seq: Schema.Number },
});
export type ThemeProviderMessage = typeof ThemeProviderMessage.Type;

class ReadThemeStorage extends Command.Service<ReadThemeStorage>()(
  "shared/theme/ReadThemeStorage",
  {
    success: ThemeProviderMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const storage = yield* ThemeStorage;
      return () =>
        storage.read.pipe(
          Effect.map((snapshot) => ThemeProviderMessage.CompletedReadThemeStorage({ snapshot })),
        );
    }),
  );
}

class WriteThemeMode extends Command.Service<WriteThemeMode>()("shared/theme/WriteThemeMode", {
  args: { mode: ThemeMode },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const storage = yield* ThemeStorage;
      return ({ mode }) => storage.writeMode(mode);
    }),
  );
}

class WriteThemePreset extends Command.Service<WriteThemePreset>()(
  "shared/theme/WriteThemePreset",
  {
    args: { preset: ThemePreset },
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const storage = yield* ThemeStorage;
      return ({ preset }) => storage.writePreset(preset);
    }),
  );
}

class FinishThemeSwitch extends Command.Service<FinishThemeSwitch>()(
  "shared/theme/FinishThemeSwitch",
  {
    args: { seq: Schema.Number },
    success: ThemeProviderMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const storage = yield* ThemeStorage;
      return ({ seq }) =>
        storage.awaitTransitionFrame.pipe(
          Effect.as(ThemeProviderMessage.FinishedThemeSwitch({ seq })),
        );
    }),
  );
}

/**
 * Provides the Command Services required by `ThemeProvider` from `ThemeStorage`.
 */
export const ThemeProviderLayer = Layer.mergeAll(
  ReadThemeStorage.layer,
  WriteThemeMode.layer,
  WriteThemePreset.layer,
  FinishThemeSwitch.layer,
);

const themeStorageChangesSubscription = Subscription.make(
  "shared/theme/storage-changes",
  Stream.unwrap(
    ThemeStorage.use((storage) =>
      Effect.succeed(
        Stream.map(storage.changes, (snapshot) =>
          ThemeProviderMessage.ChangedStorageSnapshot({ snapshot }),
        ),
      ),
    ),
  ),
);

export const ThemeProvider = Html.component({
  name: "ThemeProvider",
  model: ThemeProviderModel,
  message: ThemeProviderMessage,
  restore: false,
  shares: {
    value: ({ model }): ThemeSharedState => ({
      mode: model.mode,
      preset: model.preset,
      resolved: resolveThemeMode(model.mode, model.systemDark),
      synced: model.synced,
    }),
    schema: ThemeSharedState,
    receives: ["RequestedSetMode", "RequestedSetPreset"],
  },
}).make({
  init: ($) =>
    $.set({
      mode: DEFAULT_THEME_MODE,
      preset: DEFAULT_THEME_PRESET,
      systemDark: false,
      synced: false,
      switching: false,
      switchSeq: 0,
    }).run(ReadThemeStorage.make()),
  update: {
    CompletedReadThemeStorage: ($, { snapshot }) =>
      $.set({
        mode: snapshot.mode,
        preset: snapshot.preset,
        systemDark: snapshot.systemDark,
        synced: true,
        switching: false,
        switchSeq: $.model.switchSeq,
      }),
    ChangedSystemDark: ($, { dark }) => {
      const transition = computeThemeSwitchPatch($.model, $.model.mode, dark);
      if (transition !== null) {
        return $.evolve({ systemDark: dark, ...transition }).run(
          FinishThemeSwitch.make({ seq: transition.switchSeq }),
        );
      }
      return $.evolve({ systemDark: dark });
    },
    ChangedStorageSnapshot: ($, { snapshot }) => {
      const transition = computeThemeSwitchPatch($.model, snapshot.mode, $.model.systemDark);
      if (transition !== null) {
        return $.evolve({
          mode: snapshot.mode,
          preset: snapshot.preset,
          synced: true,
          ...transition,
        }).run(FinishThemeSwitch.make({ seq: transition.switchSeq }));
      }
      return $.evolve({
        mode: snapshot.mode,
        preset: snapshot.preset,
        synced: true,
      });
    },
    RequestedSetMode: ($, { mode }) => {
      const transition = computeThemeSwitchPatch($.model, mode, $.model.systemDark);
      if (transition !== null) {
        return $.evolve({
          mode,
          synced: true,
          ...transition,
        }).run(
          WriteThemeMode.make({ mode }),
          FinishThemeSwitch.make({ seq: transition.switchSeq }),
        );
      }
      return $.evolve({ mode, synced: true }).run(WriteThemeMode.make({ mode }));
    },
    RequestedSetPreset: ($, { preset }) =>
      $.evolve({ preset, synced: true }).run(WriteThemePreset.make({ preset })),
    FinishedThemeSwitch: ($, { seq }) =>
      seq === $.model.switchSeq ? $.evolve({ switching: false }) : $.model,
  },
  subscriptions: ({ model }) =>
    model.synced
      ? [
          HtmlSubscription.onMediaQuery("(prefers-color-scheme: dark)", (dark) =>
            ThemeProviderMessage.ChangedSystemDark({ dark }),
          ),
          themeStorageChangesSubscription,
        ]
      : [],
  head: ({ model }) => {
    const base: Array<HtmlHead.Entry> = [
      HtmlHead.meta({ name: "color-scheme", content: "light dark" }),
    ];
    if (!model.synced) {
      return base;
    }
    const resolved = resolveThemeMode(model.mode, model.systemDark);
    base.push(
      HtmlHead.htmlData("data-theme", model.preset),
      HtmlHead.meta({
        name: "theme-color",
        content: resolved === "dark" ? THEME_COLOR_DARK : THEME_COLOR_LIGHT,
      }),
    );
    if (resolved === "dark") {
      base.push(HtmlHead.htmlClass("dark"));
    }
    if (model.switching) {
      base.push(HtmlHead.htmlClass("theme-switching"));
    }
    return base;
  },
});
