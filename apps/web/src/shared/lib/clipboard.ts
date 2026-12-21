import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";

export interface ClipboardServiceShape {
  readonly writeText: (text: string) => Effect.Effect<boolean>;
  readonly currentOrigin: Effect.Effect<string>;
}

export interface ClipboardMemoryOptions {
  readonly origin?: string | undefined;
  readonly succeed?: boolean | undefined;
}

export interface ClipboardMemoryHandle {
  readonly layer: Layer.Layer<ClipboardService>;
  readonly copied: () => Effect.Effect<ReadonlyArray<string>>;
}

export class ClipboardService extends Context.Service<ClipboardService, ClipboardServiceShape>()(
  "@app/ClipboardService",
) {
  static readonly layerServer: Layer.Layer<ClipboardService> = Layer.succeed(ClipboardService, {
    writeText: () => Effect.succeed(false),
    currentOrigin: Effect.succeed(""),
  });

  static readonly layerBrowser: Layer.Layer<ClipboardService> = Layer.succeed(ClipboardService, {
    writeText: (text) =>
      Effect.promise(async () => {
        try {
          if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
          }
          return false;
        } catch {
          return false;
        }
      }),
    currentOrigin: Effect.sync(() => (typeof window !== "undefined" ? window.location.origin : "")),
  });

  static readonly makeMemory = (options: ClipboardMemoryOptions = {}): ClipboardMemoryHandle => {
    const copiedRef = Ref.makeUnsafe<ReadonlyArray<string>>([]);
    const shouldSucceed = options.succeed ?? true;
    const origin = options.origin ?? "https://santa.example.com";

    const layer = Layer.succeed(ClipboardService, {
      writeText: (text) =>
        shouldSucceed
          ? Ref.update(copiedRef, (prev) => [...prev, text]).pipe(Effect.as(true))
          : Effect.succeed(false),
      currentOrigin: Effect.succeed(origin),
    });

    return {
      layer,
      copied: () => Ref.get(copiedRef),
    };
  };

  static readonly layerMemory = (
    options: ClipboardMemoryOptions = {},
  ): Layer.Layer<ClipboardService> => ClipboardService.makeMemory(options).layer;
}
