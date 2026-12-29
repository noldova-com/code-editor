/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type ICaretRows, Required, type TextDocument, TextPosition, TextSelection } from "@noldova/code.editor";
import { BinarySearchService } from "@noldova/context.collections";

import type { CodeBlock } from "./code-block.ts";

export class FoldedRows implements ICaretRows {
  private readonly document: TextDocument;
  private readonly starts: readonly number[];
  private readonly ends: readonly number[];
  private readonly rows: ICaretRows | null;

  // Folds with no line in view between them hide one run of lines.
  public constructor(document: TextDocument, hidden: readonly CodeBlock[], rows: ICaretRows | null) {
    const starts: number[] = [];
    const ends: number[] = [];
    for (const block of hidden) {
      if (block.line === ends.at(-1))
        ends.pop();
      else
        starts.push(block.line);
      ends.push(block.line + block.hidden);
    }
    this.document = document;
    this.starts = starts;
    this.ends = ends;
    this.rows = rows;
  }

  public goalOf(position: TextPosition): number {
    return this.rows?.goalOf(position) ?? position.column;
  }

  public hides(line: number): boolean {
    return !Object.isNull(this.runOf(line));
  }

  public standOf(position: TextPosition, isForward: boolean): TextPosition {
    const run: number | null = this.runOf(position.line);
    if (Object.isNull(run))
      return position;
    const end: number = Required.at(this.ends, run);

    return isForward && end < this.document.lineCount ? new TextPosition(end, 0) : this.endOf(Required.at(this.starts, run) - 1);
  }

  // The part of a selection that is in view. An end moves over hidden lines only inward, so nothing is added, and stays where the selection holds all of them.
  // A selection with no part in view is a caret at the end of the line that heads the hidden lines.
  public shownOf(selection: TextSelection): TextSelection {
    const { anchor, head }: TextSelection = selection;
    const isBackward: boolean = anchor.compareTo(head) > 0;
    const [start, end]: readonly [TextPosition, TextPosition] = isBackward ? [head, anchor] : [anchor, head];
    const first: number | null = this.runOf(start.line);
    const last: number | null = this.runOf(end.line);
    if (Object.isNull(first) && Object.isNull(last))
      return selection;
    if (first === last)
      return new TextSelection(this.standOf(start, false));
    const from: TextPosition = Object.isNull(first) || start.equals(new TextPosition(Required.at(this.starts, first), 0)) ? start : this.standOf(start, true);
    const to: TextPosition = Object.isNull(last) || end.equals(this.endOf(Required.at(this.ends, last) - 1)) ? end : this.standOf(end, false);

    return isBackward ? new TextSelection(to, from) : new TextSelection(from, to);
  }

  public moved(position: TextPosition, rows: number, goal: number): TextPosition {
    const step: number = Math.sign(rows);
    let at: TextPosition = position;
    for (let left: number = Math.abs(rows); left > 0; left--) {
      const next: TextPosition | null = this.movedOne(at, step, goal);
      if (Object.isNull(next))
        return step < 0 ? new TextPosition(at.line, 0) : this.endOf(at.line);
      at = next;
    }

    return at;
  }

  // Null past the first and the last line in view. Hidden lines are passed from their edge, so a wrapped line that heads them is entered by its last row.
  private movedOne(position: TextPosition, step: number, goal: number): TextPosition | null {
    const next: TextPosition | null = this.stepped(position, step, goal);
    const run: number | null = Object.isNull(next) ? null : this.runOf(next.line);
    if (Object.isNull(run))
      return next;
    const end: number = Required.at(this.ends, run);
    if (step > 0 && end === this.document.lineCount)
      return null;

    return this.stepped(step < 0 ? new TextPosition(Required.at(this.starts, run), 0) : this.endOf(end - 1), step, goal);
  }

  private stepped(from: TextPosition, step: number, goal: number): TextPosition | null {
    if (!Object.isNull(this.rows))
      return this.rows.moved(from, step, goal);
    const line: number = from.line + step;

    return line < 0 || line >= this.document.lineCount ? null : new TextPosition(line, Math.min(goal, this.document.lineText(line).length));
  }

  private runOf(line: number): number | null {
    const run: number = BinarySearchService.upperBound(this.starts, line) - 1;

    return run >= 0 && line < Required.at(this.ends, run) ? run : null;
  }

  private endOf(line: number): TextPosition {
    return new TextPosition(line, this.document.lineText(line).length);
  }
}
