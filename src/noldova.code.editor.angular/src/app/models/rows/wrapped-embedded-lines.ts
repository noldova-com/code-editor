/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required, TextPosition } from "@noldova/code.editor";

import type { CodeEmbeddedLines } from "./code-embedded-lines.ts";
import type { CodeRow } from "./code-row.ts";
import { InsertedRows } from "./inserted-rows.ts";
import type { LineBreaker } from "./line-breaker.ts";
import type { RowBuilder } from "./row-builder.ts";
import { RowPiece } from "./row-piece.ts";

export class WrappedEmbeddedLines extends InsertedRows {
  public override readonly beforeLine: number;
  public override readonly rowCount: number;
  private readonly rows: CodeEmbeddedLines;
  private readonly starts: readonly (readonly number[])[];
  private readonly lines: readonly number[];

  public constructor(rows: CodeEmbeddedLines, breaker: LineBreaker) {
    super(rows.beforeLine);

    this.beforeLine = rows.beforeLine;
    this.rows = rows;
    this.starts = Array.from({ length: rows.lineCount }, (_, i) => breaker.startsOf(rows.document.lineText(rows.startLine + i)));
    this.lines = this.starts.flatMap((t, i) => new Array<number>(t.length).fill(i));
    this.rowCount = this.lines.length;
  }

  public override get largestNumber(): number {
    return this.rows.largestNumber;
  }

  public override get firstLine(): number {
    return this.rows.firstLine;
  }

  public override placeOf(index: number): TextPosition {
    const line: number = Required.at(this.lines, index);

    return new TextPosition(line, Required.at(Required.at(this.starts, line), index - this.lines.indexOf(line)));
  }

  public override rowOf(place: TextPosition): number {
    const line: number = Math.min(place.line, this.starts.length - 1);

    return this.lines.indexOf(line) + Required.at(this.starts, line).findLastIndex(t => t <= place.column);
  }

  public override rowAt(builder: RowBuilder, _line: number, index: number): CodeRow {
    const at: number = Required.at(this.lines, index);
    const line: number = this.rows.startLine + at;

    return builder.embeddedRow(this.rows, line, RowPiece.at(Required.at(this.starts, at), index - this.lines.indexOf(at), this.rows.document.lineText(line).length));
  }
}
