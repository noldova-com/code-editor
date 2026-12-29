/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextDocument } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";

import type { ICodeDecorations } from "../../../../src/app/interfaces/i-code-decorations.ts";
import { CodeBar } from "../../../../src/app/models/decorations/code-bar.ts";
import type { CodeBarAction } from "../../../../src/app/models/decorations/code-bar-action.ts";
import { CodeDecorations } from "../../../../src/app/models/decorations/code-decorations.ts";
import type { CodeGutterMarker } from "../../../../src/app/models/decorations/code-gutter-marker.ts";
import type { CodeLineDecoration } from "../../../../src/app/models/decorations/code-line-decoration.ts";
import type { CodeRangeDecoration } from "../../../../src/app/models/decorations/code-range-decoration.ts";
import { CodeBlocks } from "../../../../src/app/models/folding/code-blocks.ts";
import { CodeFold } from "../../../../src/app/models/folding/code-fold.ts";
import { FoldTails } from "../../../../src/app/models/folding/fold-tails.ts";
import { CodeEmbeddedLines } from "../../../../src/app/models/rows/code-embedded-lines.ts";
import type { CodeInsertedRows } from "../../../../src/app/models/rows/code-inserted-rows.ts";
import { CodeSpacer } from "../../../../src/app/models/rows/code-spacer.ts";
import { LineBreaker } from "../../../../src/app/models/rows/line-breaker.ts";
import { LineWraps } from "../../../../src/app/models/rows/line-wraps.ts";
import { RowLayout } from "../../../../src/app/models/rows/row-layout.ts";
import { TopRow } from "../../../../src/app/models/rows/top-row.ts";
import type { TextMeasure } from "../../../../src/app/models/text-measure.ts";
import { TextProbe } from "../../../fixtures/text-probe.fixture.ts";

describe("TopRow", () => {
  const long: string = "0123456789".repeat(4);
  const document: TextDocument = TextDocument.fromText(["a", long, "b", "c", "d", "e", "f"].join("\n"));
  const other: TextDocument = TextDocument.fromText(["x", long, "y"].join("\n"));
  const wrapsOf = (cells: number): LineWraps => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);

    return new LineWraps(document, new LineBreaker(measure, measure.spaceWidth * cells));
  };
  const layoutOf = (wraps: LineWraps | null, rows: readonly CodeInsertedRows[], least: ReadonlyMap<number, number> = new Map<number, number>()): RowLayout =>
    new RowLayout(document.lineCount, new CodeBlocks(document.lineCount, new List<ICodeDecorations>([new CodeDecorations(new List<CodeLineDecoration>(), new List<CodeRangeDecoration>(),
      new List<CodeGutterMarker>(), new List<CodeInsertedRows>(rows))]), new List<CodeFold>([new CodeFold(3, 2, true)]), wraps, least).blocks, wraps?.rows);
  const all: readonly CodeInsertedRows[] = [new CodeBar("bar", 1, "note", null, new List<CodeBarAction>()), new CodeEmbeddedLines(1, other, 0, 3), new CodeSpacer(6, 2)];
  const least: ReadonlyMap<number, number> = new Map<number, number>([[2, 3]]);
  const movedTo = (from: RowLayout, fromWraps: LineWraps | null, to: RowLayout, toWraps: LineWraps | null): readonly (number | null)[] =>
    Array.from({ length: from.rowCount }, (_, i) => TopRow.of(from, fromWraps, i).rowIn(to, toWraps));

  it("keeps the row below a line that heads a closed fold: as that row, as the line's last one once the closing line follows the text, or as the fold that hides the line", () => {
    using wide = wrapsOf(20);
    using narrow = wrapsOf(10);
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const fold: CodeFold = new CodeFold(2, 2, true, null, true, null, true);
    const layoutWith = (wraps: LineWraps, room: number, folds: readonly CodeFold[]): RowLayout =>
      new RowLayout(document.lineCount, new CodeBlocks(document.lineCount, new List<ICodeDecorations>([new CodeDecorations(new List<CodeLineDecoration>(), new List<CodeRangeDecoration>(),
        new List<CodeGutterMarker>(), new List<CodeInsertedRows>([new CodeEmbeddedLines(2, other, 0, 1), new CodeSpacer(2, 1)]))]), new List<CodeFold>(folds), wraps, new Map<number, number>(),
      new FoldTails(document, wraps, measure, 0, room)).blocks, wraps.rows);
    const below: RowLayout = layoutWith(narrow, 0, [fold]);
    const top: TopRow = TopRow.of(below, narrow, 5);

    expect([below.rowAt(5).isLowered, below.rowAt(6).isLowered, top.isBlank, top.line, top.column]).toEqual([true, false, false, 1, 30]);
    expect([top.rowIn(below, narrow), top.rowIn(layoutWith(wide, 0, [fold]), wide), top.rowIn(layoutWith(wide, 1000, [fold]), wide)]).toEqual([5, 3, 2]);
    expect(top.rowIn(layoutWith(wide, 0, [new CodeFold(0, 4, true)]), wide)).toBe(0);
    expect(movedTo(below, narrow, below, narrow)).toEqual([0, 1, 2, 3, 4, 5, 6, null, 8, 9, 10]);
    expect(TopRow.ofEmbedded(2, 0, 0).rowIn(below, narrow)).toBe(6);
  });

  it("finds the row of a line, a bar, an embedded line or a fold again at any width, by the column the row starts at, and keeps no place for a blank row", () => {
    using wide = wrapsOf(20);
    using narrow = wrapsOf(10);
    const unwrapped: RowLayout = layoutOf(null, all, least);
    const wideRows: RowLayout = layoutOf(wide, all, least);
    const narrowRows: RowLayout = layoutOf(narrow, all, least);

    expect(movedTo(wideRows, wide, wideRows, wide)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, null, null, 11, 12, null, null, 15]);
    expect(movedTo(wideRows, wide, narrowRows, narrow)).toEqual([0, 1, 2, 3, 5, 7, 8, 10, 12, null, null, 15, 16, null, null, 19]);
    expect(movedTo(narrowRows, narrow, wideRows, wide)).toEqual([0, 1, 2, 3, 3, 4, 4, 5, 6, 6, 7, 7, 8, null, null, 11, 12, null, null, 15]);
    expect(movedTo(wideRows, wide, unwrapped, null)).toEqual([0, 1, 2, 3, 3, 4, 5, 5, 6, null, null, 9, 10, null, null, 13]);
    expect(movedTo(unwrapped, null, wideRows, wide)).toEqual([0, 1, 2, 3, 5, 6, 8, null, null, 11, 12, null, null, 15]);
    expect([TopRow.of(wideRows, wide, 9).isBlank, TopRow.of(wideRows, wide, 8).isBlank, TopRow.of(wideRows, wide, 13).isBlank]).toEqual([true, false, true]);
  });

  it("goes to the line below inserted rows that are gone, and to the last row of ones that got shorter", () => {
    using wraps = wrapsOf(20);
    const from: RowLayout = layoutOf(wraps, all);
    const shorter: readonly CodeInsertedRows[] = [...all.slice(0, 1), new CodeEmbeddedLines(1, other, 0, 1)];
    const rowOf5 = (to: RowLayout, toWraps: LineWraps | null): number | null => TopRow.of(from, wraps, 5).rowIn(to, toWraps);

    expect([rowOf5(layoutOf(null, []), null), rowOf5(layoutOf(wraps, []), wraps), rowOf5(layoutOf(wraps, all.slice(0, 1)), wraps), rowOf5(layoutOf(null, all.slice(0, 1)), null),
      rowOf5(layoutOf(null, [...all.slice(0, 1), new CodeSpacer(2, 1)]), null)]).toEqual([1, 1, 2, 2, 2]);
    expect([rowOf5(layoutOf(wraps, shorter), wraps), rowOf5(layoutOf(null, shorter), null)]).toEqual([2, 2]);
  });

  it("finds an embedded line by its line in its own document, in whichever rows hold it, and goes to the closest one above it or to the line below", () => {
    using wraps = wrapsOf(20);
    const wrapped: RowLayout = layoutOf(wraps, all);
    const parts: RowLayout = layoutOf(null, [...all.slice(0, 1), new CodeEmbeddedLines(1, other, 0, 1), new CodeEmbeddedLines(1, other, 2, 1)]);
    const top: TopRow = TopRow.of(wrapped, wraps, 4);

    expect([top.embeddedLine, top.column, TopRow.of(wrapped, wraps, 1).embeddedLine, TopRow.of(wrapped, wraps, 0).embeddedLine]).toEqual([1, 20, null, null]);
    expect([TopRow.ofEmbedded(1, 1, 20).rowIn(wrapped, wraps), TopRow.ofEmbedded(1, 1, 0).rowIn(wrapped, wraps)]).toEqual([4, 3]);
    expect([0, 1, 2].map(t => TopRow.ofEmbedded(1, t, 0).rowIn(parts, null))).toEqual([2, 2, 3]);
    expect([TopRow.ofEmbedded(3, 1, 0).rowIn(parts, null), TopRow.ofEmbedded(2, 1, 0).rowIn(parts, null)]).toEqual([6, 5]);
    expect(TopRow.of(wrapped, wraps, wrapped.rowCount - 2).column).toBe(0);
  });
});
