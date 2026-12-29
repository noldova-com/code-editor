/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TextDocument, TextPosition } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { FoldShortcut } from "../../../../src/app/enums/fold-shortcut.ts";
import type { ICodeDecorations } from "../../../../src/app/interfaces/i-code-decorations.ts";
import { CodeBlocks } from "../../../../src/app/models/folding/code-blocks.ts";
import { CodeFold } from "../../../../src/app/models/folding/code-fold.ts";
import { FoldShortcuts } from "../../../../src/app/models/folding/fold-shortcuts.ts";
import { FoldedRows } from "../../../../src/app/models/folding/folded-rows.ts";
import { CodeDecorations } from "../../../../src/app/models/decorations/code-decorations.ts";
import type { CodeInsertedRows } from "../../../../src/app/models/rows/code-inserted-rows.ts";
import { CodeSpacer } from "../../../../src/app/models/rows/code-spacer.ts";
import { LineBreaker } from "../../../../src/app/models/rows/line-breaker.ts";
import { LineWraps } from "../../../../src/app/models/rows/line-wraps.ts";
import { RowLayout } from "../../../../src/app/models/rows/row-layout.ts";
import type { TextMeasure } from "../../../../src/app/models/text-measure.ts";
import { DecoratedFixture } from "../../../fixtures/decorated.fixture.ts";
import { TextProbe } from "../../../fixtures/text-probe.fixture.ts";

describe("A headed fold", () => {
  const blocksOf = (...folds: readonly CodeFold[]): CodeBlocks => new CodeBlocks(20, new List<ICodeDecorations>(), new List<CodeFold>(folds));

  it("hides its lines without a row of its own, and puts them on the line that heads it", () => {
    const layout: RowLayout = new RowLayout(20, blocksOf(new CodeFold(3, 4, true, null, true), new CodeFold(8, 12, true, null, true)).blocks);

    expect(layout.rowCount).toBe(4);
    expect([0, 1, 2, 3].map(t => layout.rowAt(t).line)).toEqual([0, 1, 2, 7]);
    expect([2, 3, 6, 7, 8, 19].map(t => layout.rowOfLine(t))).toEqual([2, 2, 2, 3, 3, 3]);
  });

  it("stands with a long chain of others that touch on the one line in view before them, and is passed with them in one step", () => {
    const count: number = 100_000;
    const chain: List<CodeFold> = new List<CodeFold>(Array.from({ length: count }, (_, i) => new CodeFold(i + 1, 1, true, null, true)));
    const blocks: CodeBlocks = new CodeBlocks(count + 2, new List<ICodeDecorations>(), chain);
    const layout: RowLayout = new RowLayout(count + 2, blocks.blocks);
    const rows: FoldedRows = new FoldedRows(TextDocument.fromText("text\n".repeat(count + 1)), blocks.blocks, null);

    expect([layout.rowCount, layout.rowOfLine(count), layout.rowOfLine(count + 1), layout.shows(count, 0), layout.shows(count + 1, 1)]).toEqual([2, 0, 1, false, true]);
    expect([rows.moved(new TextPosition(0, 4), 1, 4).line, rows.standOf(new TextPosition(count, 2), false), rows.standOf(new TextPosition(5, 0), true).line])
      .toEqual([count + 1, new TextPosition(0, 4), count + 1]);
  });

  it("stands on the row of a plain fold that hides its heading line, past the rows inserted before it", () => {
    const rows: List<ICodeDecorations> = new List<ICodeDecorations>([new CodeDecorations(undefined, undefined, undefined, new List<CodeInsertedRows>([new CodeSpacer(3, 2), new CodeSpacer(6, 1)]))]);
    const layout: RowLayout = new RowLayout(10, new CodeBlocks(10, rows, new List<CodeFold>([new CodeFold(1, 2, true), new CodeFold(3, 1, true, null, true), new CodeFold(6, 2, true, null, true)])).blocks);

    expect([1, 2, 3, 4, 5, 6, 7, 8].map(t => layout.rowOfLine(t))).toEqual([1, 1, 1, 4, 5, 5, 5, 7]);
  });

  it("isn't headed at the first line, which has none before it", () => {
    expect([new CodeFold(0, 2, true, null, true).headed, new CodeFold(1, 2, true, null, true).toggleLine]).toEqual([false, 0]);
  });

  it("folds and unfolds by its heading line", () => {
    const [outer, inner, closed] = [new CodeFold(1, 9, false, null, true), new CodeFold(4, 2, false, null, true), new CodeFold(11, 3, true, null, true)];
    const folds: List<CodeFold> = new List<CodeFold>([outer, inner, closed]);

    expect([0, 3, 5, 7].map(t => FoldShortcuts.foldAt(folds, t, FoldShortcut.Fold))).toEqual([outer, inner, inner, outer]);
    expect([10, 14].map(t => FoldShortcuts.foldAt(folds, t, FoldShortcut.Unfold))).toEqual([closed, null]);
  });

  it("unfolds by its heading line before a plain fold beside that line, in either order, and leaves that one the lines with no toggle", () => {
    const [plain, headed] = [new CodeFold(0, 2, true), new CodeFold(3, 1, true, null, true)];

    for (const folds of [[plain, headed], [headed, plain]])
      expect([0, 2, 4].map(t => FoldShortcuts.foldAt(new List<CodeFold>(folds), t, FoldShortcut.Unfold))).toEqual([plain, headed, null]);
    expect(FoldShortcuts.foldAt(new List<CodeFold>([plain]), 2, FoldShortcut.Unfold)).toBe(plain);
  });

  it("is passed by a caret that moves up and down, which stops at the first and the last line in view", () => {
    const document: TextDocument = TextDocument.fromText(Array.from({ length: 20 }, () => "text").join("\n"));
    const rows: FoldedRows = new FoldedRows(document, blocksOf(new CodeFold(3, 4, true, null, true), new CodeFold(18, 2, true, null, true)).blocks, null);
    const moved = (line: number, count: number): readonly number[] => {
      const { line: to, column } = rows.moved(new TextPosition(line, 2), count, 2);

      return [to, column];
    };

    expect([moved(2, 1), moved(7, -1), moved(1, 3), moved(17, 1), moved(1, -3)]).toEqual([[7, 2], [2, 2], [8, 2], [17, 4], [0, 0]]);
  });

  it("is passed together with one that follows it at once", () => {
    const document: TextDocument = TextDocument.fromText(Array.from({ length: 20 }, () => "text").join("\n"));
    const rows: FoldedRows = new FoldedRows(document, blocksOf(new CodeFold(3, 4, true, null, true), new CodeFold(7, 2, true, null, true)).blocks, null);

    expect([rows.moved(new TextPosition(2, 1), 1, 1), rows.moved(new TextPosition(9, 1), -1, 1)]).toEqual([new TextPosition(9, 1), new TextPosition(2, 1)]);
  });

  it("is passed row by row where lines wrap, entering its wrapped heading line by its last row from below", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const document: TextDocument = TextDocument.fromText(["first", "0123456789abcdefghijklm", "hidden", "0123456789abc", "after", "last"].join("\n"));
    using wraps = new LineWraps(document, new LineBreaker(measure, measure.spaceWidth * 10));
    const rows: FoldedRows = new FoldedRows(document, blocksOf(new CodeFold(2, 2, true, null, true)).blocks, wraps);
    const path = (from: TextPosition, step: number): readonly (readonly number[])[] => {
      const places: (readonly number[])[] = [];
      let at: TextPosition = from;
      for (let moves: number = 0; moves < 6; moves++) {
        at = rows.moved(at, step, 1);
        places.push([at.line, at.column]);
      }

      return places;
    };

    expect(path(new TextPosition(0, 1), 1)).toEqual([[1, 1], [1, 11], [1, 21], [4, 1], [5, 1], [5, 4]]);
    expect(path(new TextPosition(5, 1), -1)).toEqual([[4, 1], [1, 21], [1, 11], [1, 1], [0, 1], [0, 0]]);
    expect(rows.goalOf(new TextPosition(1, 12))).toBe(2);
  });

  it("moves the caret and the view past its lines from the keyboard in a very long file full of them", async () => {
    const count: number = 100_000;
    const folds: readonly CodeFold[] = Array.from({ length: count / 10 }, (_, i) => new CodeFold(i * 10 + 1, 8, true, null, true));
    const view: DecoratedFixture = await DecoratedFixture.renderAsync(Array.from({ length: count }, (_, i) => `line ${i}`).join("\n"), [], folds);
    const height: number = view.at(".nol-code-editor-line", 0).getBoundingClientRect().height;
    const shown = (): readonly string[] => [...view.all(".nol-code-editor-line")].slice(0, 4).map(t => t.textContent);

    const first: readonly string[] = shown();
    view.fixture.componentInstance.focus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    const caret: number = view.fixture.componentInstance.caret().line;

    expect([first, caret]).toEqual([["line 0", "line 9", "line 10", "line 19"], 19]);
    expect(Math.abs(view.at(".nol-code-editor-scroller", 0).scrollHeight - count / 5 * height)).toBeLessThan(2 * height);
  });

  it("ends its heading line with a mark while it is collapsed, in the fold's color, which opens it", async () => {
    const [plain, colored] = [new CodeFold(1, 2, true, null, true), new CodeFold(4, 1, true, null, true, "rgb(255, 0, 0)")];
    const view: DecoratedFixture = await DecoratedFixture.renderAsync("a\nb\nc\nd\ne\nf\ng", [], [plain, colored, new CodeFold(6, 1, false, null, true, "rgb(0, 0, 255)")]);
    const marks: readonly HTMLElement[] = [...view.all(".nol-code-editor-fold-mark")];

    expect(marks.map(t => [t.closest(".nol-code-editor-line")?.textContent, t.classList.contains("nol-code-editor-fold-marked"), t.style.color]))
      .toEqual([["a", false, ""], ["d", true, "rgb(255, 0, 0)"]]);
    marks[1]?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    expect(view.toggles).toEqual([colored]);
  });
});
