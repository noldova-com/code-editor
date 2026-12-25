/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { signal, untracked, type WritableSignal } from "@angular/core";
import type { ComponentFixture } from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";
import { TextDocument, TokenCache, UndoHistory } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CodeEditorComponent } from "../../../../src/app/components/code-editor/code-editor.component.ts";
import { CodeDecorations } from "../../../../src/app/models/decorations/code-decorations.ts";
import type { CodeGutterMarker } from "../../../../src/app/models/decorations/code-gutter-marker.ts";
import type { CodeLineDecoration } from "../../../../src/app/models/decorations/code-line-decoration.ts";
import type { CodeRangeDecoration } from "../../../../src/app/models/decorations/code-range-decoration.ts";
import { CodeEmbeddedLines } from "../../../../src/app/models/rows/code-embedded-lines.ts";
import type { CodeInsertedRows } from "../../../../src/app/models/rows/code-inserted-rows.ts";
import { CodeEditorRegistries } from "../../../../src/app/services/code-editor-registries.ts";
import { ColoringScope } from "../../../../src/app/services/coloring-scope.ts";
import { Resources } from "../../../../src/resources.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { FixedHighlighter } from "../../../fixtures/fixed-highlighter.fixture.ts";
import { KeywordTokenizer } from "../../../fixtures/keyword-tokenizer.fixture.ts";
import { RenderOptions } from "../../../fixtures/render-options.fixture.ts";
import { WatchedTokenizer } from "../../../fixtures/watched-tokenizer.fixture.ts";

describe("CodeEditorComponent coloring the lines in view", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["performance"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const colored = (view: EditorFixture): number => view.all(".nol-code-editor-scroller:not([inert]) .nol-code-editor-token-keyword").length;
  const opacity = (view: EditorFixture): string => getComputedStyle(view.one(".nol-code-editor-sizer")).opacity;
  const setTokenizer = (view: EditorFixture, tokenizer: WatchedTokenizer): void => view.fixture.componentRef.setInput("language",
    FixedHighlighter.register(TestBed.inject(CodeEditorRegistries).registries, () => Promise.resolve(tokenizer)));
  const open = (view: EditorFixture): void => {
    const opened: TextDocument = TextDocument.fromText(EditorFixture.code(20_000, "const first = 0;"));
    view.fixture.componentRef.setInput("document", opened);
    view.fixture.componentRef.setInput("history", new UndoHistory(opened));
    view.fixture.detectChanges();
  };

  // The texts a person sees in the view's box, whether the view or its picture of the last document draws them.
  const seenTexts = (view: EditorFixture): readonly string[] => {
    const box: DOMRect = view.host.getBoundingClientRect();

    return view.all(".nol-code-editor-line").filter(t => {
      const line: DOMRect = t.getBoundingClientRect();

      return line.bottom > box.top + 1 && line.top < box.bottom - 1 && t.checkVisibility({ opacityProperty: true });
    }).map(t => t.textContent);
  };
  const paintedAsync = async (): Promise<void> => {
    await EditorFixture.nextFrameAsync();
    await new Promise<void>(resolve => setTimeout(resolve));
    await new Promise<void>(resolve => setTimeout(resolve));
  };

  it("draws no frame without text on a switch: the last document's lines stay, where they were, until the next one's are colored", async () => {
    const first: string = EditorFixture.code(1_000, "const old = 0;").replaceAll("value", "old");
    const seen: (readonly string[])[] = [];
    let view: EditorFixture | null = null;
    const watch = (): void => {
      if (!Object.isNull(view))
        seen.push(seenTexts(view));
    };
    const shown: EditorFixture = await EditorFixture.renderAsync(first, new RenderOptions(new WatchedTokenizer(() => {
      watch();
      vi.advanceTimersByTime(Resources.firstColoringMilliseconds);
    })));
    await shown.scrollToAsync(2_000);
    await paintedAsync();
    const last: readonly string[] = seenTexts(shown);
    view = shown;
    let isOn: boolean = true;
    const draw = (): void => {
      watch();
      if (isOn)
        requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);

    open(shown);
    const drawn: readonly string[] = seenTexts(shown);
    const covered: boolean = shown.all(".nol-code-editor-scroller[inert]").length === 1;
    await shown.stableAsync();
    await paintedAsync();
    isOn = false;

    expect(last.length).toBeGreaterThan(3);
    expect(last.every(t => t.startsWith("const old"))).toBe(true);
    expect([drawn, covered]).toEqual([last, true]);
    expect(seen.length).toBeGreaterThan(last.length);
    expect(seen.filter(t => t.length === 0)).toEqual([]);
    expect(seen.filter(t => t.some(n => n.startsWith("const old")) && t.some(n => !n.startsWith("const old")))).toEqual([]);
    expect(seenTexts(shown).some(t => t.startsWith("const old"))).toBe(false);
    expect([shown.all(".nol-code-editor-scroller").length, opacity(shown)]).toEqual([1, "1"]);
    expect(colored(shown)).toBe(shown.all(".nol-code-editor-line").length);
    shown.fixture.destroy();
  });

  it("never goes back to the last document once a frame showed the next one plain, when its tokenizer comes right after that frame", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("let old;", new RenderOptions(new KeywordTokenizer()));
    await paintedAsync();
    const loaded: PromiseWithResolvers<WatchedTokenizer> = Promise.withResolvers<WatchedTokenizer>();
    const seen: (readonly string[])[] = [];
    const watch = (): number => seen.push(seenTexts(view));
    const opened: TextDocument = TextDocument.fromText(EditorFixture.code(20_000, "const first = 0;"));

    view.fixture.componentRef.setInput("language", FixedHighlighter.register(TestBed.inject(CodeEditorRegistries).registries, () => loaded.promise));
    view.fixture.componentRef.setInput("document", opened);
    view.fixture.componentRef.setInput("history", new UndoHistory(opened));
    // After Angular's own callback of this frame, so its next rendering is a task after the paint, and before the view's, which come with its rendering here.
    requestAnimationFrame(() => loaded.resolve(new WatchedTokenizer(() => {
      watch();
      vi.advanceTimersByTime(Resources.firstColoringMilliseconds);
    })));
    view.fixture.detectChanges();
    watch();
    await DomWait.untilAsync("the lines are colored", () => colored(view) > 0);
    watch();

    expect(seen.length).toBeGreaterThan(3);
    expect(seen.filter(t => t[0] !== "const first = 0;")).toEqual([]);
    view.fixture.destroy();
  });

  it("keeps the picture of the last document seen through two switches in a row", async () => {
    const tokenizer: WatchedTokenizer = new WatchedTokenizer(() => vi.advanceTimersByTime(Resources.firstColoringMilliseconds));
    const view: EditorFixture = await EditorFixture.renderAsync("let old;", new RenderOptions(tokenizer));
    await paintedAsync();

    open(view);
    open(view);
    const seen: readonly string[] = seenTexts(view);
    await view.stableAsync();

    expect(seen).toEqual(["let old;"]);
    expect([view.all(".nol-code-editor-scroller").length, opacity(view)]).toEqual([1, "1"]);
    expect(seenTexts(view)).not.toContain("let old;");
    view.fixture.destroy();
  });

  it("shows a document already on the screen plain while a slow tokenizer reads it, a line in each task, and colors its lines all at once", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.code(20_000, "const first = 0;"));
    const lines: number = view.all(".nol-code-editor-line").length;
    const shown: number[] = [];
    const opacities: Set<string> = new Set<string>();
    const turns: Set<number> = new Set<number>();
    let turn: number = 0;
    await EditorFixture.nextFrameAsync();
    await EditorFixture.nextFrameAsync();

    setTokenizer(view, new WatchedTokenizer(() => {
      shown.push(colored(view));
      opacities.add(opacity(view));
      turns.add(turn);
      queueMicrotask(() => turn++);
      vi.advanceTimersByTime(Resources.backgroundSliceMilliseconds);
    }));
    await view.stableAsync();

    expect(lines).toBeGreaterThan(10);
    expect(shown.slice(0, lines)).toEqual(new Array<number>(lines).fill(0));
    expect(turns.size).toBeGreaterThanOrEqual(lines);
    expect([...opacities]).toEqual(["1"]);
    expect(colored(view)).toBe(lines);
    view.fixture.destroy();
  });

  it("draws them colored from the first when a tokenizer used before reads them in time", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("let old;", new RenderOptions(new KeywordTokenizer()));

    open(view);

    expect(view.texts(".nol-code-editor-line")[0]).toBe("const first = 0;");
    expect([colored(view), opacity(view)]).toEqual([view.all(".nol-code-editor-line").length, "1"]);
    await view.stableAsync();
    view.fixture.destroy();
  });

  it("keeps a new document unseen, able to hold the focus, while its tokenizer reads it, and shows it colored", async () => {
    const tokenizer: WatchedTokenizer = new WatchedTokenizer(() => vi.advanceTimersByTime(Resources.backgroundSliceMilliseconds));
    const view: EditorFixture = await EditorFixture.renderAsync("let old;", new RenderOptions(tokenizer));

    open(view);
    const drawn: readonly unknown[] = [colored(view), opacity(view), view.texts(".nol-code-editor-line")[0]];
    view.editor.focus();
    const focused: boolean = document.activeElement === view.input;
    await view.stableAsync();

    expect([drawn, focused]).toEqual([[0, "0", "const first = 0;"], true]);
    expect([colored(view), opacity(view)]).toEqual([view.all(".nol-code-editor-line").length, "1"]);
    view.fixture.destroy();
  });

  it("shows a new document plain once its tokenizer took too long, and colors it when it is read", async () => {
    const seen: string[] = [];
    const ends: (() => void)[] = [];
    const start: typeof setTimeout = setTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation((handler: () => void, delay?: number): ReturnType<typeof setTimeout> => {
      if (delay === Resources.coloringHoldMilliseconds)
        ends.push(handler);

      return start(handler, delay);
    });
    let shown: EditorFixture | null = null;
    let read: number = 0;
    const tokenizer: WatchedTokenizer = new WatchedTokenizer(() => {
      vi.advanceTimersByTime(Resources.firstColoringMilliseconds);
      if (Object.isNull(shown))
        return;
      read++;
      if (read === 3)
        ends.at(-1)?.();
      if (read === 3 || read === 5) {
        shown.fixture.detectChanges();
        seen.push(`${opacity(shown)} ${colored(shown)}`);
      }
    });
    const view: EditorFixture = await EditorFixture.renderAsync("let old;", new RenderOptions(tokenizer));
    shown = view;

    open(view);
    seen.push(`${opacity(view)} ${colored(view)}`);
    await view.stableAsync();

    expect(seen).toEqual(["0 0", "1 0", "1 0"]);
    expect([colored(view), opacity(view)]).toEqual([view.all(".nol-code-editor-line").length, "1"]);
    view.fixture.destroy();
  });

  it("waits, its lines ready, for the other views in its coloring scope: unseen for a moment, then plain, and colored once they are ready", async () => {
    TestBed.configureTestingModule({ providers: [ColoringScope] });
    const other: WritableSignal<boolean> = signal<boolean>(false);
    const scope: ColoringScope = TestBed.inject(ColoringScope);
    const ends: (() => void)[] = [];
    const start: typeof setTimeout = setTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation((handler: () => void, delay?: number): ReturnType<typeof setTimeout> => {
      if (delay === Resources.coloringHoldMilliseconds)
        ends.push(handler);

      return start(handler, delay);
    });
    const view: EditorFixture = await EditorFixture.renderAsync("let old;", new RenderOptions(new KeywordTokenizer()));
    const leave: () => void = scope.join(other);
    const seen: string[] = [];

    other.set(true);
    open(view);
    seen.push(`${opacity(view)} ${colored(view)}`);
    ends.at(-1)?.();
    view.fixture.detectChanges();
    seen.push(`${opacity(view)} ${colored(view)}`);
    other.set(false);
    view.fixture.detectChanges();
    seen.push(`${opacity(view)} ${colored(view)}`);
    other.set(true);
    view.fixture.detectChanges();
    seen.push(`${opacity(view)} ${colored(view)}`);
    leave();
    await view.stableAsync();

    const lines: number = view.all(".nol-code-editor-line").length;
    expect(lines).toBeGreaterThan(10);
    expect(seen).toEqual(["0 0", "1 0", `1 ${lines}`, `1 ${lines}`]);
    view.fixture.destroy();
  });

  it("holds up the other views in its coloring scope only while it reads its lines in view", async () => {
    TestBed.configureTestingModule({ providers: [ColoringScope] });
    const scope: ColoringScope = TestBed.inject(ColoringScope);
    const during: boolean[] = [];
    const view: EditorFixture = await EditorFixture.renderAsync("let old;");
    const plain: boolean = scope.isColoring();

    setTokenizer(view, new WatchedTokenizer(() => during.push(untracked(scope.isColoring))));
    await view.stableAsync();
    const read: boolean = scope.isColoring();
    const stops: boolean[] = [];
    open(view);
    stops.push(scope.isColoring());
    view.fixture.componentRef.setInput("language", null);
    await view.stableAsync();
    stops.push(scope.isColoring());

    expect([plain, during[0], read]).toEqual([false, true, false]);
    expect(stops).toEqual([false, false]);
    view.fixture.destroy();
    expect(scope.isColoring()).toBe(false);
  });

  it("colors a view created hidden once it is shown, also when no line of its own is in view", async () => {
    const other: TextDocument = TextDocument.fromText(EditorFixture.code(100, "const first = 0;"));
    using cache = new TokenCache(other, new KeywordTokenizer());
    const own: TextDocument = TextDocument.fromText("let own;");
    const fixture: ComponentFixture<CodeEditorComponent> = TestBed.createComponent(CodeEditorComponent);
    const view: EditorFixture = new EditorFixture(fixture, own, new UndoHistory(own));
    view.host.style.height = "15rem";
    view.host.style.display = "none";
    fixture.componentRef.setInput("document", own);
    fixture.componentRef.setInput("history", view.history);
    fixture.componentRef.setInput("label", "Code");
    fixture.componentRef.setInput("decorations", new List([new CodeDecorations(new List<CodeLineDecoration>(), new List<CodeRangeDecoration>(),
      new List<CodeGutterMarker>(), new List<CodeInsertedRows>([new CodeEmbeddedLines(0, other, 0, 100, cache)]))]));
    const read: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    setTokenizer(view, new WatchedTokenizer(() => read.resolve()));
    fixture.autoDetectChanges();
    await read.promise;
    await view.stableAsync();
    const hidden: number = view.all(".nol-code-editor-line").length;

    view.host.style.display = "";
    await DomWait.untilAsync("the lines are colored", () => colored(view) > 0);

    expect(hidden).toBe(0);
    expect([colored(view), opacity(view)]).toEqual([view.all(".nol-code-editor-line").length, "1"]);
    expect(view.texts(".nol-code-editor-line")).not.toContain("let own;");
    fixture.destroy();
  });

  it("leaves them plain and settles when the language goes before they are read", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.code(20_000, "const first = 0;"));
    let read: number = 0;

    setTokenizer(view, new WatchedTokenizer(() => {
      vi.advanceTimersByTime(Resources.backgroundSliceMilliseconds);
      if (++read === 3)
        view.fixture.componentRef.setInput("language", null);
    }));
    await view.stableAsync();

    expect(read).toBeGreaterThanOrEqual(3);
    expect(read).toBeLessThan(view.all(".nol-code-editor-line").length);
    expect(colored(view)).toBe(0);
    view.fixture.destroy();
  });
});
