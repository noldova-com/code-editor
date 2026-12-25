/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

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

  const colored = (view: EditorFixture): number => view.all(".nol-code-editor-token-keyword").length;
  const opacity = (view: EditorFixture): string => getComputedStyle(view.one(".nol-code-editor-sizer")).opacity;
  const setTokenizer = (view: EditorFixture, tokenizer: WatchedTokenizer): void => view.fixture.componentRef.setInput("language",
    FixedHighlighter.register(TestBed.inject(CodeEditorRegistries).registries, () => Promise.resolve(tokenizer)));
  const open = (view: EditorFixture): void => {
    const opened: TextDocument = TextDocument.fromText(EditorFixture.code(20_000, "const first = 0;"));
    view.fixture.componentRef.setInput("document", opened);
    view.fixture.componentRef.setInput("history", new UndoHistory(opened));
    view.fixture.detectChanges();
  };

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
