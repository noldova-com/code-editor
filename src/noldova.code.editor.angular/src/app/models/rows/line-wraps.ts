/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ICaretRows, TextChange, TextDocument } from "@noldova/code.editor";
import { TextPosition } from "@noldova/code.editor";

import { LineBreaker } from "./line-breaker.ts";
import { RowPiece } from "./row-piece.ts";

export class LineWraps implements ICaretRows, Disposable {
  public readonly breaker: LineBreaker;
  private readonly document: TextDocument;
  private readonly stop: () => void;
  private wrapped: ReadonlyMap<number, readonly number[]>;
  private counted: ReadonlyMap<number, number>;
  private lineCount: number;

  public constructor(document: TextDocument, breaker: LineBreaker) {
    this.document = document;
    this.breaker = breaker;
    this.lineCount = document.lineCount;
    this.wrapped = this.wrappedIn(0, document.lineCount);
    this.counted = LineWraps.countsOf(this.wrapped);
    this.stop = document.onChange(t => this.follow(t));
  }

  public get counts(): ReadonlyMap<number, number> {
    return this.counted;
  }

  public startsOf(line: number): readonly number[] {
    return this.wrapped.get(line) ?? LineBreaker.unbroken;
  }

  public goalOf(position: TextPosition): number {
    return position.column - this.pieceOf(position).start;
  }

  public moved(position: TextPosition, rows: number, goal: number): TextPosition {
    const from: number = this.pieceOf(position).index;
    let line: number = position.line;
    let index: number = from + rows;
    while (index < 0 && line > 0) {
      line--;
      index += this.startsOf(line).length;
    }
    while (index >= this.startsOf(line).length && line < this.document.lineCount - 1) {
      index -= this.startsOf(line).length;
      line++;
    }
    const shown: number = Math.min(this.startsOf(line).length - 1, Math.max(0, index));
    const text: string = this.document.lineText(line);
    if (rows !== 0 && line === position.line && shown === from)
      return new TextPosition(line, rows < 0 ? 0 : text.length);
    const piece: RowPiece = RowPiece.at(this.startsOf(line), shown, text.length);

    return new TextPosition(line, piece.columnOf(text, piece.start + goal));
  }

  public [Symbol.dispose](): void {
    this.stop();
  }

  private pieceOf(position: TextPosition): RowPiece {
    return RowPiece.holding(this.startsOf(position.line), position.column, this.document.lineText(position.line).length);
  }

  private wrappedIn(first: number, end: number): Map<number, readonly number[]> {
    const wrapped: Map<number, readonly number[]> = new Map<number, readonly number[]>();
    for (let line: number = first; line < end; line++) {
      const starts: readonly number[] = this.breaker.startsOf(this.document.lineText(line));
      if (starts.length > 1)
        wrapped.set(line, starts);
    }

    return wrapped;
  }

  private follow(change: TextChange): void {
    const first: number = Math.min(...change.edits.select(t => t.oldRange.start.line));
    const end: number = Math.max(...change.edits.select(t => t.oldRange.end.line)) + 1;
    const added: number = this.document.lineCount - this.lineCount;
    const old: readonly (readonly [number, readonly number[]])[] = [...this.wrapped];
    this.lineCount = this.document.lineCount;
    this.wrapped = new Map<number, readonly number[]>([
      ...old.filter(([line]) => line < first),
      ...this.wrappedIn(first, end + added),
      ...old.filter(([line]) => line >= end).map(([line, starts]): readonly [number, readonly number[]] => [line + added, starts])
    ]);
    this.counted = LineWraps.countsOf(this.wrapped);
  }

  private static countsOf(wrapped: ReadonlyMap<number, readonly number[]>): ReadonlyMap<number, number> {
    return new Map<number, number>([...wrapped].map(([line, starts]): readonly [number, number] => [line, starts.length]));
  }
}
