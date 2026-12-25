/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TestBed } from "@angular/core/testing";
import { TextDocument, UndoHistory } from "@noldova/code.editor";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CodeEditorRegistries } from "../../../../src/app/services/code-editor-registries.ts";
import { Resources } from "../../../../src/resources.ts";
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
  });

  const colored = (view: EditorFixture): number => view.all(".nol-code-editor-token-keyword").length;
  const setTokenizer = (view: EditorFixture, tokenizer: WatchedTokenizer): void => view.fixture.componentRef.setInput("language",
    FixedHighlighter.register(TestBed.inject(CodeEditorRegistries).registries, () => Promise.resolve(tokenizer)));
  const open = (view: EditorFixture): void => {
    const opened: TextDocument = TextDocument.fromText(EditorFixture.code(20_000, "const first = 0;"));
    view.fixture.componentRef.setInput("document", opened);
    view.fixture.componentRef.setInput("history", new UndoHistory(opened));
    view.fixture.detectChanges();
  };

  it("shows them plain while a slow tokenizer reads them, a line in each task, and colors them all at once", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.code(20_000, "const first = 0;"));
    const lines: number = view.all(".nol-code-editor-line").length;
    const shown: number[] = [];
    const turns: Set<number> = new Set<number>();
    let turn: number = 0;

    setTokenizer(view, new WatchedTokenizer(() => {
      shown.push(colored(view));
      turns.add(turn);
      queueMicrotask(() => turn++);
      vi.advanceTimersByTime(Resources.backgroundSliceMilliseconds);
    }));
    await view.stableAsync();

    expect(lines).toBeGreaterThan(10);
    expect(shown.slice(0, lines)).toEqual(new Array<number>(lines).fill(0));
    expect(turns.size).toBeGreaterThanOrEqual(lines);
    expect(colored(view)).toBe(lines);
    view.fixture.destroy();
  });

  it("draws them colored from the first when a tokenizer used before reads them within one slice", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("let old;", new RenderOptions(new KeywordTokenizer()));

    open(view);

    expect(view.texts(".nol-code-editor-line")[0]).toBe("const first = 0;");
    expect(colored(view)).toBe(view.all(".nol-code-editor-line").length);
    await view.stableAsync();
    view.fixture.destroy();
  });

  it("draws them plain first when a tokenizer used before takes longer than one slice, and colors them all at once", async () => {
    const tokenizer: WatchedTokenizer = new WatchedTokenizer(() => vi.advanceTimersByTime(Resources.backgroundSliceMilliseconds));
    const view: EditorFixture = await EditorFixture.renderAsync("let old;", new RenderOptions(tokenizer));

    open(view);
    const drawn: number = colored(view);
    await view.stableAsync();

    expect([drawn, view.texts(".nol-code-editor-line")[0]]).toEqual([0, "const first = 0;"]);
    expect(colored(view)).toBe(view.all(".nol-code-editor-line").length);
    view.fixture.destroy();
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
