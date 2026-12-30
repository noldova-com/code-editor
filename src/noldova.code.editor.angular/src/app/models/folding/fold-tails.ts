/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { TextDocument } from "@noldova/code.editor";

import { Resources } from "../../../resources.ts";
import type { LineWraps } from "../rows/line-wraps.ts";
import { RowPiece } from "../rows/row-piece.ts";
import type { TextMeasure } from "../text-measure.ts";
import type { CodeFold } from "./code-fold.ts";

// Where a wrapped view shows the closing lines of closed folds: after the text that heads the fold, or, where that leaves too little room, on a row of their own below it.
export class FoldTails {
  private readonly document: TextDocument;
  private readonly wraps: LineWraps;
  private readonly measure: TextMeasure;
  private readonly markWidth: number;
  private readonly room: number;

  public constructor(document: TextDocument, wraps: LineWraps, measure: TextMeasure, markWidth: number, room: number) {
    this.document = document;
    this.wraps = wraps;
    this.measure = measure;
    this.markWidth = markWidth;
    this.room = room;
  }

  public needsRow(fold: CodeFold): boolean {
    const line: number | null = FoldTails.lineOf(fold, this.document.lineCount);
    if (Object.isNull(line))
      return false;
    const heading: string = this.document.lineText(fold.toggleLine);
    const starts: readonly number[] = this.wraps.startsOf(fold.toggleLine);
    const last: RowPiece = RowPiece.at(starts, starts.length - 1, heading.length);

    return this.widthOf(heading.slice(last.start)) + this.markWidth + this.widthOf(this.document.lineText(line).trimStart()) > this.room + Resources.measureTolerance;
  }

  private widthOf(text: string): number {
    const cell: number | null = this.measure.cellWidth;

    return !Object.isNull(cell) && Resources.cellTextPattern.test(text) ? text.length * cell : this.measure.x(text, text.length);
  }

  // The closing line that a closed fold shows, or null when it shows none or the document ends before it.
  public static lineOf(fold: CodeFold, lineCount: number): number | null {
    const end: number = fold.startLine + fold.lineCount;

    return fold.tailed && fold.collapsed && fold.lineCount > 0 && end <= lineCount ? end - 1 : null;
  }
}
