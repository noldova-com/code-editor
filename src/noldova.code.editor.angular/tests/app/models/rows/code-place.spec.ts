/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";

import type { ICodeDecorations } from "../../../../src/app/interfaces/i-code-decorations.ts";
import { CodeDecorations } from "../../../../src/app/models/decorations/code-decorations.ts";
import type { CodeGutterMarker } from "../../../../src/app/models/decorations/code-gutter-marker.ts";
import type { CodeLineDecoration } from "../../../../src/app/models/decorations/code-line-decoration.ts";
import type { CodeRangeDecoration } from "../../../../src/app/models/decorations/code-range-decoration.ts";
import { CodeBlocks } from "../../../../src/app/models/folding/code-blocks.ts";
import type { CodeFold } from "../../../../src/app/models/folding/code-fold.ts";
import type { CodeInsertedRows } from "../../../../src/app/models/rows/code-inserted-rows.ts";
import { CodePlace } from "../../../../src/app/models/rows/code-place.ts";
import { CodeSpacer } from "../../../../src/app/models/rows/code-spacer.ts";
import { RowLayout } from "../../../../src/app/models/rows/row-layout.ts";
import { TopRow } from "../../../../src/app/models/rows/top-row.ts";

describe("CodePlace", () => {
  it("names the line at the top with how far its row is scrolled, and for blank rows the line after them, or the last one", () => {
    const layers: List<ICodeDecorations> = new List<ICodeDecorations>([new CodeDecorations(new List<CodeLineDecoration>(), new List<CodeRangeDecoration>(),
      new List<CodeGutterMarker>(), new List<CodeInsertedRows>([new CodeSpacer(1, 1), new CodeSpacer(3, 1)]))]);
    const layout: RowLayout = new RowLayout(3, new CodeBlocks(3, layers, new List<CodeFold>(), null, new Map<number, number>()).blocks);
    const places: readonly CodePlace[] = [0, 1, 2, 4].map(t => CodePlace.of(TopRow.of(layout, null, t), 3, 0.5, 4));

    expect(places.map(t => [t.line, t.isBlank, t.rest, t.left])).toEqual([[0, false, 0.5, 4], [1, true, 0, 4], [1, false, 0.5, 4], [2, true, 0, 4]]);
    expect(places.map(t => t.top.rowIn(layout, null))).toEqual([0, 2, 2, 3]);
  });

  it("gives the place of another line or an embedded one, at the same column and scrolled as far", () => {
    const place: CodePlace = CodePlace.of(TopRow.ofLine(4, 12), 9, 0.5, 3);
    const places: readonly CodePlace[] = [place.at(7), place.atEmbedded(5, 2), place.atEmbedded(5, 2).at(1)];

    expect(places.map(t => [t.line, t.embeddedLine, t.isBlank, t.top.column, t.rest, t.left])).toEqual([
      [7, null, false, 12, 0.5, 3], [5, 2, false, 12, 0.5, 3], [1, null, false, 12, 0.5, 3]]);
  });
});
