/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type ICaretRows, type TextDocument, TextPosition } from "@noldova/code.editor";
import { BinarySearchService } from "@noldova/context.collections";

import type { CodeBlock } from "./code-block.ts";

export class FoldedRows implements ICaretRows {
  private readonly document: TextDocument;
  private readonly hidden: readonly CodeBlock[];
  private readonly lines: readonly number[];
  private readonly rows: ICaretRows | null;

  public constructor(document: TextDocument, hidden: readonly CodeBlock[], rows: ICaretRows | null) {
    this.document = document;
    this.hidden = hidden;
    this.lines = hidden.map(t => t.line);
    this.rows = rows;
  }

  public goalOf(position: TextPosition): number {
    return this.rows?.goalOf(position) ?? position.column;
  }

  public moved(position: TextPosition, rows: number, goal: number): TextPosition {
    const step: number = Math.sign(rows);
    let at: TextPosition = position;
    for (let left: number = Math.abs(rows); left > 0; left--) {
      const next: TextPosition | null = this.movedOne(at, step, goal);
      if (Object.isNull(next))
        return new TextPosition(at.line, step < 0 ? 0 : this.document.lineText(at.line).length);
      at = next;
    }

    return at;
  }

  // Null past the first and the last line in view. A line hidden in a fold is passed from the fold's edge, so a wrapped line that heads one is entered by its last row, and
  // folds with no line in view between them are passed together.
  private movedOne(position: TextPosition, step: number, goal: number): TextPosition | null {
    let from: TextPosition = position;
    for (;;) {
      const next: TextPosition | null = this.rows?.moved(from, step, goal) ?? this.onLine(from.line + step, goal);
      if (Object.isNull(next))
        return null;
      const block: CodeBlock | undefined = this.hidden[BinarySearchService.upperBound(this.lines, next.line) - 1];
      if (Object.isUndefined(block) || next.line >= block.line + block.hidden)
        return next;
      const last: number = block.line + block.hidden - 1;
      if (step > 0 && last === this.document.lineCount - 1)
        return null;
      from = step < 0 ? new TextPosition(block.line, 0) : new TextPosition(last, this.document.lineText(last).length);
    }
  }

  private onLine(line: number, goal: number): TextPosition | null {
    return line < 0 || line >= this.document.lineCount ? null : new TextPosition(line, Math.min(goal, this.document.lineText(line).length));
  }
}
