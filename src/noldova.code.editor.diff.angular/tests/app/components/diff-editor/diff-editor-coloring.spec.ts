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
import { CodeEditorRegistries } from "@noldova/code.editor.angular";
import { DocumentDiff } from "@noldova/code.editor.diff";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { DiffInputs } from "../../../fixtures/diff-inputs.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { FixedHighlighter } from "../../../fixtures/fixed-highlighter.fixture.ts";
import { PaneColors } from "../../../fixtures/pane-colors.fixture.ts";
import { WatchedTokenizer } from "../../../fixtures/watched-tokenizer.fixture.ts";

const HOLD_MILLISECONDS: number = 250;
const LINE_MILLISECONDS: number = 6;
const SHORT: string = "const a = 0;\nconst b = 0;";
const LONG: string = Array.from({ length: 12 }, (_, i) => `const a${i} = 0;`).join("\n");

describe("DiffEditorComponent coloring its sides", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["performance"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const slow = (): WatchedTokenizer => new WatchedTokenizer(() => vi.advanceTimersByTime(LINE_MILLISECONDS));
  const paintedAsync = async (): Promise<void> => {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await new Promise<void>(resolve => setTimeout(resolve));
    await new Promise<void>(resolve => setTimeout(resolve));
  };
  const coloredAsync = (colors: PaneColors): Promise<void> =>
    DomWait.untilAsync("both sides are colored", () => colors.now().every(t => t === PaneColors.colored));

  it.each([["original", SHORT, LONG], ["modified", LONG, SHORT]])("colors both sides in the same frame when the language comes after the text and the %s side is read first",
    async (_, original, modified) => {
      const view: DiffFixture = await DiffFixture.renderAsync(original, modified, DiffLayout.SideBySide);
      await paintedAsync();
      const colors: PaneColors = new PaneColors(view);
      const before: readonly string[] = colors.now();

      view.fixture.componentRef.setInput(DiffInputs.language,
        FixedHighlighter.register(TestBed.inject(CodeEditorRegistries).registries, () => Promise.resolve(slow())));
      await coloredAsync(colors);
      await view.stableAsync();
      colors.stop();

      expect(before).toEqual([PaneColors.plain, PaneColors.plain]);
      expect(colors.seen.at(-1)).toEqual([PaneColors.colored, PaneColors.colored]);
      expect(colors.halves()).toEqual([]);
      view.fixture.destroy();
    });

  it("goes from the last diff to the next one, colored, in the same frame on both sides", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(SHORT, SHORT, DiffLayout.SideBySide, slow());
    await paintedAsync();
    const colors: PaneColors = new PaneColors(view);
    const next: DocumentDiff = new DocumentDiff(TextDocument.fromText(SHORT), TextDocument.fromText(LONG));
    await next.settledAsync();

    view.fixture.componentRef.setInput(DiffInputs.diff, next);
    view.fixture.componentRef.setInput(DiffInputs.history, new UndoHistory(next.modified));
    view.fixture.detectChanges();
    const held: readonly string[] = colors.now();
    await coloredAsync(colors);
    await view.stableAsync();
    colors.stop();

    expect(held).toEqual([PaneColors.last, PaneColors.last]);
    expect(colors.seen.at(-1)).toEqual([PaneColors.colored, PaneColors.colored]);
    expect(colors.halves()).toEqual([]);
    view.fixture.destroy();
  });

  it("shows the next diff plain in the same frame on both sides once the first of them waited too long", async () => {
    const ends: (() => void)[] = [];
    const start: typeof setTimeout = setTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation((handler: () => void, delay?: number): ReturnType<typeof setTimeout> => {
      if (delay === HOLD_MILLISECONDS)
        ends.push(handler);

      return start(handler, delay);
    });
    const view: DiffFixture = await DiffFixture.renderAsync(SHORT, SHORT, DiffLayout.SideBySide, slow());
    await paintedAsync();
    const colors: PaneColors = new PaneColors(view);
    const next: DocumentDiff = new DocumentDiff(TextDocument.fromText(LONG), TextDocument.fromText(`${LONG}\nconst b = 0;`));
    await next.settledAsync();
    ends.length = 0;

    view.fixture.componentRef.setInput(DiffInputs.diff, next);
    view.fixture.componentRef.setInput(DiffInputs.history, new UndoHistory(next.modified));
    view.fixture.detectChanges();
    const looks: (readonly string[])[] = [colors.now()];
    const holds: number = ends.length;
    ends[0]?.();
    view.fixture.detectChanges();
    looks.push(colors.now());
    await coloredAsync(colors);
    await view.stableAsync();
    colors.stop();

    expect(holds).toBe(2);
    expect(looks).toEqual([[PaneColors.last, PaneColors.last], [PaneColors.plain, PaneColors.plain]]);
    expect(colors.halves()).toEqual([]);
    view.fixture.destroy();
  });
});
