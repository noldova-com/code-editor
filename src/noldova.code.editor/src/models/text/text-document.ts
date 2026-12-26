/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { BinarySearchService, type IReadOnlyList, List } from "@noldova/context.collections";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";

import { EditsOverlapException } from "../../exceptions/edits-overlap.exception.js";
import { Resources } from "../../resources.js";
import { NextTask } from "../../services/background/next-task.js";
import { Required } from "../../services/required.js";
import { AppliedEdit } from "../editing/applied-edit.js";
import { KeptEdit } from "./kept-edit.js";
import { LineChunk } from "./line-chunk.js";
import { LineReplacement } from "./line-replacement.js";
import { LineRun } from "./line-run.js";
import { TextChange } from "./text-change.js";
import type { TextEdit } from "./text-edit.js";
import { TextPosition } from "./text-position.js";
import { TextRange } from "./text-range.js";

export class TextDocument {
  private chunks: readonly LineChunk[];
  private lineStarts: number[] = [];
  private offsetStarts: number[] = [];
  private totalLines: number = 0;
  private totalLength: number = 0;
  private currentVersion: number = 0;
  private lastChunk: number = 0;
  private readonly listeners: Set<(change: TextChange, reverted: TextChange | null) => void> = new Set<(change: TextChange, reverted: TextChange | null) => void>();

  private constructor(chunks: readonly LineChunk[]) {
    this.chunks = chunks;
    this.reindex();
  }

  public static fromText(text: string): TextDocument {
    const building: Generator<void, LineChunk[]> = TextDocument.chunksOf(text);
    let step: IteratorResult<void, LineChunk[]> = building.next();
    while (step.done !== true)
      step = building.next();

    return new TextDocument(step.value);
  }

  public static async fromTextAsync(text: string, pause: () => Promise<void> = NextTask.waitAsync): Promise<TextDocument> {
    const building: Generator<void, LineChunk[]> = TextDocument.chunksOf(text);
    let step: IteratorResult<void, LineChunk[]> = building.next();
    while (step.done !== true) {
      await pause();
      step = building.next();
    }
    await pause();

    return new TextDocument(step.value);
  }

  public get version(): number {
    return this.currentVersion;
  }

  public get lineCount(): number {
    return this.totalLines;
  }

  public get length(): number {
    return this.totalLength;
  }

  public lineText(line: number): string {
    this.requireLine(line);
    const index: number = this.chunkIndexOf(line);

    return Required.at(this.chunks, index).textAt(line - Required.at(this.lineStarts, index));
  }

  public lineEnding(line: number): string {
    this.requireLine(line);
    const index: number = this.chunkIndexOf(line);

    return Required.at(this.chunks, index).endingAt(line - Required.at(this.lineStarts, index));
  }

  public text(): string {
    return this.chunks.reduce((text, chunk) => text + chunk.text(), String.empty);
  }

  public textIn(range: TextRange): string {
    this.requirePosition(range.start);
    this.requirePosition(range.end);
    const { start, end } = range;
    if (start.line === end.line)
      return this.lineText(start.line).slice(start.column, end.column);
    const parts: string[] = [this.lineText(start.line).slice(start.column), this.lineEnding(start.line)];
    let line: number = start.line + 1;
    while (line < end.line) {
      const index: number = this.chunkIndexOf(line);
      const first: number = Required.at(this.lineStarts, index);
      const chunk: LineChunk = Required.at(this.chunks, index);
      const next: number = Math.min(end.line, first + chunk.lineCount);
      parts.push(chunk.linesText(line - first, next - first));
      line = next;
    }
    parts.push(this.lineText(end.line).slice(0, end.column));

    return parts.reduce((text, part) => text + part, String.empty);
  }

  public offsetAt(position: TextPosition): number {
    this.requirePosition(position);
    const index: number = this.chunkIndexOf(position.line);
    const local: number = position.line - Required.at(this.lineStarts, index);

    return Required.at(this.offsetStarts, index) + Required.at(this.chunks, index).offsetOf(local) + position.column;
  }

  public positionAt(offset: number): TextPosition {
    TextPosition.requireCount(offset, Resources.offsetParameter);
    if (offset > this.totalLength)
      throw new ArgumentOutOfRangeException(Resources.offsetParameter, offset, Resources.formatOffsetOutOfRange(offset, this.totalLength));
    const index: number = BinarySearchService.floorIndex(this.offsetStarts, offset);
    const chunk: LineChunk = Required.at(this.chunks, index);
    const rest: number = offset - Required.at(this.offsetStarts, index);
    const local: number = chunk.lineAt(rest);

    return new TextPosition(Required.at(this.lineStarts, index) + local, Math.min(rest - chunk.offsetOf(local), chunk.textAt(local).length));
  }

  public apply(edits: IReadOnlyList<TextEdit>): TextChange {
    return this.changeWith(edits, null);
  }

  public revert(change: TextChange): TextChange {
    return this.changeWith(change.inverse(), change);
  }

  public onChange(listener: (change: TextChange, reverted: TextChange | null) => void): () => void {
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  }

  public textBetween(start: number, end: number): string {
    return this.textIn(new TextRange(this.positionAt(start), this.positionAt(end)));
  }

  private changeWith(edits: IReadOnlyList<TextEdit>, reverted: TextChange | null): TextChange {
    if (edits.count() === 0)
      throw new ArgumentException(Resources.editsEmpty, Resources.editsParameter);
    for (const edit of edits) {
      this.requirePosition(edit.range.start);
      this.requirePosition(edit.range.end);
    }
    const sorted: readonly TextEdit[] = [...edits].sort((a, b) => a.range.start.compareTo(b.range.start));
    for (let index = 1; index < sorted.length; index++) {
      const previous: TextEdit = Required.at(sorted, index - 1);
      const current: TextEdit = Required.at(sorted, index);
      if (current.range.start.compareTo(previous.range.end) < 0)
        throw new EditsOverlapException(previous.range, current.range);
    }
    const removed: readonly (string | LineRun)[] = sorted.map(t => this.contentIn(t.range));
    const oldOffsets: readonly number[] = sorted.map(t => this.offsetAt(t.range.start));
    const inserted: readonly (string | LineRun)[] = sorted.map(t => KeptEdit.contentOf(t));
    const runs: readonly LineRun[] = inserted.map(t => LineRun.of(t));
    this.replaceLines(TextDocument.replacementsOf(this, sorted, runs));
    this.currentVersion++;
    const change: TextChange = new TextChange(this.currentVersion, TextDocument.applied(sorted, inserted, runs, removed, oldOffsets));
    for (const listener of this.listeners)
      listener(change, reverted);

    return change;
  }

  // A long removed text stays the lines it was, shared with the document's chunks; its text is made only when somebody reads it.
  // So does a short one whose text has other line breaks than its lines, such as a lone CR before an empty line that ends with LF.
  private contentIn(range: TextRange): string | LineRun {
    const { start, end } = range;
    if (end.line - start.line <= Resources.chunkLines) {
      const text: string = this.textIn(range);
      if (start.line === end.line || LineRun.of(text).lineBreaks === end.line - start.line)
        return text;
    }
    const chunks: LineChunk[] = [];
    let line: number = start.line;
    while (line < end.line) {
      const index: number = this.chunkIndexOf(line);
      const first: number = Required.at(this.lineStarts, index);
      const chunk: LineChunk = Required.at(this.chunks, index);
      const next: number = Math.min(end.line, first + chunk.lineCount);
      const part: LineChunk = chunk.part(line - first, next - first);
      chunks.push(line === start.line && start.column > 0 ? part.withFirstLine(part.textAt(0).slice(start.column)) : part);
      line = next;
    }

    return new LineRun(chunks, this.lineText(end.line).slice(0, end.column));
  }

  private static applied(sorted: readonly TextEdit[], inserted: readonly (string | LineRun)[], runs: readonly LineRun[],
    removed: readonly (string | LineRun)[], oldOffsets: readonly number[]): List<AppliedEdit> {
    const applied: List<AppliedEdit> = new List<AppliedEdit>();
    let lineDelta: number = 0;
    let columnDelta: number = 0;
    let lastEndLine: number = -1;
    for (let index = 0; index < sorted.length; index++) {
      const edit: TextEdit = Required.at(sorted, index);
      const { start, end } = edit.range;
      const startLine: number = start.line + lineDelta;
      const startColumn: number = start.line === lastEndLine ? start.column + columnDelta : start.column;
      const { lineBreaks, tail }: LineRun = Required.at(runs, index);
      const newRange: TextRange = new TextRange(new TextPosition(startLine, startColumn), new TextPosition(startLine + lineBreaks, lineBreaks === 0 ? startColumn + tail.length : tail.length));
      const newEnd: TextPosition = newRange.end;
      applied.add(new AppliedEdit(edit.range, newRange, Required.at(removed, index), Required.at(inserted, index), Required.at(oldOffsets, index)));
      lineDelta += lineBreaks - (end.line - start.line);
      columnDelta = newEnd.column - end.column;
      lastEndLine = end.line;
    }

    return applied;
  }

  // Edits that share a line become one replacement of the lines they reach.
  private static replacementsOf(document: TextDocument, sorted: readonly TextEdit[], runs: readonly LineRun[]): readonly LineReplacement[] {
    const replacements: LineReplacement[] = [];
    let start: number = 0;
    let lines: LineChunk[] = [];
    let open: string[] = [];
    for (let index = 0; index < sorted.length; index++) {
      const { range }: TextEdit = Required.at(sorted, index);
      const previous: TextPosition | undefined = sorted[index - 1]?.range.end;
      const joined: number | null = !Object.isUndefined(previous) && previous.line === range.start.line ? previous.column : null;
      if (Object.isNull(joined)) {
        start = range.start.line;
        lines = [];
        open = [];
      }
      open.push(document.lineText(range.start.line).slice(joined ?? 0, range.start.column));
      const run: LineRun = Required.at(runs, index);
      for (const chunk of run.chunks) {
        const before: string = open.join(String.empty);
        lines.push(String.isNullOrEmpty(before) ? chunk : chunk.withFirstLine(before + chunk.textAt(0)));
        open = [];
      }
      open.push(run.tail);
      if (sorted[index + 1]?.range.start.line === range.end.line)
        continue;
      open.push(document.lineText(range.end.line).slice(range.end.column));
      lines.push(LineChunk.ofLines([open.join(String.empty)], [document.lineEnding(range.end.line)]));
      replacements.push(new LineReplacement(start, range.end.line - start + 1, lines));
    }

    return replacements;
  }

  // One pass over the chunks from the first to the last one the replacements reach, each copied once; the others stay as they are.
  private replaceLines(replacements: readonly LineReplacement[]): void {
    const from: number = this.chunkIndexOf(Required.at(replacements, 0).start);
    const chunks: LineChunk[] = [];
    let index: number = from;
    let at: number = 0;
    let taken: number = 0;
    let small: LineChunk | null = null;
    for (; index < this.chunks.length && (at < replacements.length || taken > 0 || !Object.isNull(small)); index++) {
      const chunk: LineChunk = Required.at(this.chunks, index);
      const first: number = Required.at(this.lineStarts, index);
      const count: number = chunk.lineCount;
      if (taken >= count) {
        taken -= count;
        continue;
      }
      const reaching: LineReplacement[] = taken === 0 ? [] : [new LineReplacement(0, taken, [])];
      taken = 0;
      for (; at < replacements.length && Required.at(replacements, at).start < first + count; at++) {
        const { start, deleteCount, lines }: LineReplacement = Required.at(replacements, at);
        const here: number = Math.min(deleteCount, first + count - start);
        reaching.push(new LineReplacement(start - first, here, lines));
        taken = deleteCount - here;
      }
      for (const piece of reaching.length === 0 ? [chunk] : chunk.replace(reaching)) {
        if (!Object.isNull(small) && small.lineCount + piece.lineCount <= Resources.chunkLines) {
          const joined: LineChunk = small.joined(piece);
          chunks[chunks.length - 1] = joined;
          small = joined.lineCount < Resources.smallChunkLines ? joined : null;
          continue;
        }
        small = reaching.length > 0 && piece.lineCount < Resources.smallChunkLines ? piece : null;
        for (let start = 0; start < piece.lineCount; start += Resources.chunkLines)
          chunks.push(piece.part(start, Math.min(piece.lineCount, start + Resources.chunkLines)));
      }
    }
    this.chunks = this.chunks.slice(0, from).concat(chunks, this.chunks.slice(index));
    this.reindex();
  }

  private reindex(): void {
    const lineStarts: number[] = [];
    const offsetStarts: number[] = [];
    let lines: number = 0;
    let offset: number = 0;
    for (const chunk of this.chunks) {
      lineStarts.push(lines);
      offsetStarts.push(offset);
      lines += chunk.lineCount;
      offset += chunk.length;
    }
    this.lineStarts = lineStarts;
    this.offsetStarts = offsetStarts;
    this.totalLines = lines;
    this.totalLength = offset;
  }

  private chunkIndexOf(line: number): number {
    if (!this.holds(this.lastChunk, line))
      this.lastChunk = this.holds(this.lastChunk + 1, line) ? this.lastChunk + 1 : BinarySearchService.floorIndex(this.lineStarts, line);

    return this.lastChunk;
  }

  private holds(index: number, line: number): boolean {
    if (index >= this.chunks.length)
      return false;
    const first: number = Required.at(this.lineStarts, index);

    return line >= first && line < first + Required.at(this.chunks, index).lineCount;
  }

  private requireLine(line: number): void {
    TextPosition.requireCount(line, Resources.lineParameter);
    if (line >= this.totalLines)
      throw new ArgumentOutOfRangeException(Resources.lineParameter, line, Resources.formatLineOutOfRange(line, this.totalLines));
  }

  private requirePosition(position: TextPosition): void {
    const length: number = this.lineText(position.line).length;
    if (position.column > length)
      throw new ArgumentOutOfRangeException(Resources.columnParameter, position.column, Resources.formatColumnOutOfRange(position.column, position.line, length));
  }

  private static *chunksOf(text: string): Generator<void, LineChunk[]> {
    const chunks: LineChunk[] = [];
    let lines: number = 0;
    let chunkStart: number = 0;
    let start: number = 0;
    let sliceEnd: number = Resources.openSliceLength;
    let feed: number = text.indexOf(Resources.lineFeed);
    let carriage: number = text.indexOf(Resources.carriageReturn);
    while (feed !== -1 || carriage !== -1) {
      const at: number = carriage === -1 || (feed !== -1 && feed < carriage) ? feed : carriage;
      const ending: string = at === feed ? Resources.lineFeed : feed === at + 1 ? Resources.carriageReturnLineFeed : Resources.carriageReturn;
      lines++;
      start = at + ending.length;
      if (feed !== -1 && feed < start)
        feed = text.indexOf(Resources.lineFeed, start);
      if (carriage !== -1 && carriage < start)
        carriage = text.indexOf(Resources.carriageReturn, start);
      if (lines === Resources.chunkLines) {
        chunks.push(LineChunk.ofSource(text.slice(chunkStart, start), lines));
        lines = 0;
        chunkStart = start;
      }
      if (start >= sliceEnd) {
        yield;
        sliceEnd = start + Resources.openSliceLength;
      }
    }
    chunks.push(LineChunk.ofSource(text.slice(chunkStart), lines + 1));

    return chunks;
  }
}
