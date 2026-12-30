/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Required, TextPosition } from "@noldova/code.editor";
import { BinarySearchService } from "@noldova/context.collections";

import type { CodeBlock } from "../folding/code-block.ts";
import { LayoutRow } from "./layout-row.ts";
import { WrappedRows } from "./wrapped-rows.ts";

export class RowLayout {
  public readonly rowCount: number;
  private readonly blocks: readonly CodeBlock[];
  private readonly lines: readonly number[];
  private readonly starts: readonly number[];
  // The row that stands for the lines each block hides.
  private readonly stands: readonly number[];
  private readonly before: readonly number[];
  private readonly wrapped: WrappedRows;

  public constructor(lineCount: number, blocks: readonly CodeBlock[], wrapped: WrappedRows = WrappedRows.unbroken(lineCount)) {
    const starts: number[] = [];
    const stands: number[] = [];
    const before: number[] = [0];
    for (const block of blocks) {
      const row: number = wrapped.rowOf(block.line);
      const added: number = Required.at(before, before.length - 1);
      starts.push(row + added);
      before.push(added + block.length - wrapped.rowOf(block.line + block.hidden) + row);
      stands.push(block.length > 0 ? row + added : RowLayout.headingRowOf(blocks, stands, before, wrapped));
    }
    this.blocks = blocks;
    this.lines = blocks.map(t => t.line);
    this.starts = starts;
    this.stands = stands;
    this.before = before;
    this.wrapped = wrapped;
    this.rowCount = wrapped.rowOf(lineCount) + Required.at(before, blocks.length);
  }

  public rowOfLine(line: number): number {
    const count: number = BinarySearchService.upperBound(this.lines, line);

    return this.hidingAt(line, count) ? Required.at(this.stands, count - 1) : this.wrapped.rowOf(line) + Required.at(this.before, count);
  }

  public rowAt(row: number): LayoutRow {
    const count: number = BinarySearchService.upperBound(this.starts, row);
    const block: CodeBlock | undefined = this.blocks[count - 1];
    const start: number = this.starts[count - 1] ?? 0;
    if (!Object.isUndefined(block) && row < start + block.length) {
      if (block.isLowered)
        return new LayoutRow(block.line - 1, null, 0, this.wrapped.startsOf(block.line - 1).length, true);

      return block.isLine ? new LayoutRow(block.line, null, 0, row - start) : new LayoutRow(block.line, block, row - start);
    }

    return this.wrapped.rowAt(row - Required.at(this.before, count));
  }

  // Whether the row is the line's own, not one that stands for it while it is hidden, nor one of the rows inserted before it.
  public shows(line: number, row: number): boolean {
    const at: LayoutRow = this.rowAt(row);

    return Object.isNull(at.block) && at.line === line;
  }

  public insertedIndexOf(block: CodeBlock): number {
    return this.blocks.indexOf(block) - this.firstInsertedAt(block.line);
  }

  public rowOfInserted(line: number, index: number, place: TextPosition): number | null {
    const at: number = this.firstInsertedAt(line) + index;
    const block: CodeBlock | undefined = this.blocks[at];

    return Object.isUndefined(block) || Object.isNull(block.rows) || block.line !== line ? null : Required.at(this.starts, at) + block.rows.rowOf(place);
  }

  public rowOfEmbedded(line: number, embedded: TextPosition): number | null {
    const firstLines: readonly number[] = this.blocks.filter(t => t.line === line && !t.isLowered).map(t => t.rows?.firstLine ?? Number.POSITIVE_INFINITY);
    const index: number = firstLines.findLastIndex(t => t <= embedded.line);

    return index < 0 ? null : this.rowOfInserted(line, index, new TextPosition(embedded.line - Required.at(firstLines, index), embedded.column));
  }

  // The row below the line's own for the closing line of the fold it heads, or null when that line follows the text.
  public rowOfLowered(line: number): number | null {
    const at: number = this.lines.indexOf(line + 1);

    return this.blocks[at]?.isLowered === true ? Required.at(this.starts, at) : null;
  }

  // A headed fold has no row of its own, so its lines stand on the line before them, or where that one stands when an earlier fold hides it.
  private static headingRowOf(blocks: readonly CodeBlock[], stands: readonly number[], before: readonly number[], wrapped: WrappedRows): number {
    const line: number = Required.at(blocks, stands.length).line - 1;
    let last: number = stands.length - 1;
    while (last >= 0 && Required.at(blocks, last).line > line)
      last--;
    const earlier: CodeBlock | undefined = blocks[last];

    return !Object.isUndefined(earlier) && line < earlier.line + earlier.hidden ? Required.at(stands, last) : wrapped.rowOf(line) + Required.at(before, last + 1);
  }

  private firstInsertedAt(line: number): number {
    const at: number = this.lines.indexOf(line);

    return this.blocks[at]?.isLowered === true ? at + 1 : at;
  }

  private hidingAt(line: number, count: number): boolean {
    const block: CodeBlock | undefined = this.blocks[count - 1];

    return !Object.isUndefined(block) && line < block.line + block.hidden;
  }
}
