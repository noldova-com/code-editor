/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { AppliedEdit, ICaretRows, TextChange, TextDocument } from "@noldova/code.editor";
import { Required, TextPosition } from "@noldova/code.editor";
import type { IReadOnlyList } from "@noldova/context.collections";

import { Resources } from "../../../resources.ts";
import type { LineBreaker } from "./line-breaker.ts";
import { RowPiece } from "./row-piece.ts";
import type { WrapChunk } from "./wrap-chunk.ts";
import { WrapRun } from "./wrap-run.ts";
import { WrappedRows } from "./wrapped-rows.ts";

export class LineWraps implements ICaretRows, Disposable {
  public readonly breaker: LineBreaker;
  private readonly document: TextDocument;
  private readonly stop: () => void;
  private readonly changing: ((change: () => void) => void) | null;
  private readonly found: Map<WrapChunk, WrapChunk> = new Map<WrapChunk, WrapChunk>();
  private shown: WrappedRows;
  private counted: ReadonlyMap<number, number> | null = null;
  private next: number = 0;
  private started: WrapRun | null = null;

  public constructor(document: TextDocument, breaker: LineBreaker, changing: ((change: () => void) => void) | null = null) {
    this.document = document;
    this.breaker = breaker;
    this.changing = changing;
    this.shown = new WrappedRows(WrapRun.unbroken(document.lineCount));
    if (document.lineCount <= Resources.wrapAtOnceLines)
      this.shown = this.withBroken(() => true);
    this.stop = document.onChange(t => this.follow(t));
  }

  public get rows(): WrappedRows {
    return this.shown;
  }

  public get counts(): ReadonlyMap<number, number> {
    return this.counted ??= this.shown.counts();
  }

  public ensure(first: number, end: number): void {
    const from: number = this.shown.chunkOf(first);
    const to: number = this.shown.chunkOf(Math.max(first, end - 1));
    if (this.shown.chunks.slice(from, to + 1).some(t => !t.isBroken))
      this.show(this.withBroken(t => t >= from && t <= to));
  }

  public ensureLines(lines: readonly number[]): void {
    const asked: ReadonlySet<number> = new Set<number>(lines.map(t => this.shown.chunkOf(t)));
    if ([...asked].some(t => !Required.at(this.shown.chunks, t).isBroken))
      this.show(this.withBroken(t => asked.has(t)));
  }

  public advance(hasTime: () => boolean): boolean {
    do {
      const chunk: WrapChunk | undefined = this.shown.chunks[this.next];
      if (Object.isUndefined(chunk)) {
        if (this.found.size > 0)
          this.show(new WrappedRows(this.shown.chunks.map(t => this.found.get(t) ?? t)));
        this.found.clear();

        return false;
      }
      if (!chunk.isBroken && !this.found.has(chunk)) {
        this.started ??= new WrapRun(this.document, this.breaker, this.shown.firstOf(this.next), chunk.lineCount);
        if (!this.started.breakRest(hasTime))
          return true;
        this.found.set(chunk, this.started.toChunk());
      }
      this.started = null;
      this.next++;
    } while (hasTime());

    return true;
  }

  public startsOf(line: number): readonly number[] {
    return this.shown.startsOf(line);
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
      index += this.brokenOf(line).length;
    }
    while (index >= this.brokenOf(line).length && line < this.document.lineCount - 1) {
      index -= this.brokenOf(line).length;
      line++;
    }
    const shown: number = Math.min(this.brokenOf(line).length - 1, Math.max(0, index));
    const text: string = this.document.lineText(line);
    if (rows !== 0 && line === position.line && shown === from)
      return new TextPosition(line, rows < 0 ? 0 : text.length);
    const piece: RowPiece = RowPiece.at(this.brokenOf(line), shown, text.length);

    return new TextPosition(line, piece.columnOf(text, piece.start + goal));
  }

  public [Symbol.dispose](): void {
    this.stop();
  }

  private pieceOf(position: TextPosition): RowPiece {
    return RowPiece.holding(this.brokenOf(position.line), position.column, this.document.lineText(position.line).length);
  }

  private brokenOf(line: number): readonly number[] {
    this.ensure(line, line + 1);

    return this.startsOf(line);
  }

  private withBroken(isAsked: (chunk: number) => boolean): WrappedRows {
    return new WrappedRows(this.shown.chunks.map((chunk, at) => {
      if (chunk.isBroken || !isAsked(at))
        return chunk;
      const found: WrapChunk | undefined = this.found.get(chunk);
      if (!Object.isUndefined(found))
        return found;
      const run: WrapRun = new WrapRun(this.document, this.breaker, this.shown.firstOf(at), chunk.lineCount);
      run.breakRest();

      return run.toChunk();
    }));
  }

  private show(rows: WrappedRows): void {
    const change = (): void => {
      this.shown = rows;
      this.counted = null;
    };
    if (Object.isNull(this.changing))
      change();
    else
      this.changing(change);
  }

  private follow(change: TextChange): void {
    const edits: IReadOnlyList<AppliedEdit> = change.edits;
    const count: number = edits.count();
    const old: WrappedRows = this.shown;
    const chunks: WrapChunk[] = [];
    let kept: number = 0;
    let added: number = 0;
    let at: number = 0;
    while (at < count) {
      const from: number = old.chunkOf(edits.get(at).oldRange.start.line);
      const first: number = at;
      const before: number = added;
      let to: number = from;
      while (at < count && old.chunkOf(edits.get(at).oldRange.start.line) <= to) {
        const edit: AppliedEdit = edits.get(at);
        to = Math.max(to, old.chunkOf(edit.oldRange.end.line));
        added += edit.newRange.end.line - edit.newRange.start.line - edit.oldRange.end.line + edit.oldRange.start.line;
        at++;
      }
      while (kept < from)
        chunks.push(Required.at(old.chunks, kept++));
      for (const chunk of this.changedWithin(from, to, edits, first, at, before, added))
        chunks.push(chunk);
      kept = to + 1;
    }
    while (kept < old.chunks.length)
      chunks.push(Required.at(old.chunks, kept++));
    this.shown = new WrappedRows(chunks);
    this.counted = null;
    this.next = 0;
    this.started = null;
  }

  private changedWithin(from: number, to: number, edits: IReadOnlyList<AppliedEdit>, first: number, end: number, before: number,
    after: number): readonly WrapChunk[] {
    const start: number = this.shown.firstOf(from);
    const old: readonly WrapChunk[] = this.shown.chunks.slice(from, to + 1);
    const lineCount: number = this.shown.firstOf(to) + Required.at(old, old.length - 1).lineCount - start + after - before;
    for (const chunk of old)
      this.found.delete(chunk);
    if (old.some(t => !t.isBroken) || edits.get(end - 1).newRange.end.line - edits.get(first).newRange.start.line >= Resources.wrapAtOnceLines)
      return WrapRun.unbroken(lineCount);

    const lines: readonly number[] = old.flatMap((chunk, i) => chunk.lines.map(t => t + this.shown.firstOf(from + i)));
    const starts: readonly (readonly number[])[] = old.flatMap(t => t.starts);
    const run: WrapRun = new WrapRun(this.document, this.breaker, start + before, lineCount);
    let line: number = start;
    let at: number = 0;
    for (let i: number = first; i < end; i++) {
      const edit: AppliedEdit = edits.get(i);
      const changed: number = Math.max(line, edit.oldRange.start.line);
      at = run.keepUntil(lines, starts, at, line, changed);
      run.breakTo(edit.newRange.end.line + 1);
      line = Math.max(changed, edit.oldRange.end.line + 1);
    }
    run.keepUntil(lines, starts, at, line, Number.MAX_SAFE_INTEGER);

    return run.toChunks();
  }
}
