/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Required, type TextDocument } from "@noldova/code.editor";

import { Resources } from "../../../resources.ts";
import type { LineBreaker } from "./line-breaker.ts";
import { WrapChunk } from "./wrap-chunk.ts";

export class WrapRun {
  private readonly document: TextDocument;
  private readonly breaker: LineBreaker;
  private readonly first: number;
  private readonly lineCount: number;
  private readonly lines: number[] = [];
  private readonly starts: (readonly number[])[] = [];
  private next: number;

  public constructor(document: TextDocument, breaker: LineBreaker, first: number, lineCount: number) {
    this.document = document;
    this.breaker = breaker;
    this.first = first;
    this.lineCount = lineCount;
    this.next = first;
  }

  public keepUntil(lines: readonly number[], starts: readonly (readonly number[])[], from: number, line: number, end: number): number {
    const moved: number = this.next - line;
    let at: number = from;
    for (; at < lines.length && Required.at(lines, at) < end; at++)
      if (Required.at(lines, at) >= line)
        this.keep(Required.at(lines, at) + moved, Required.at(starts, at));
    this.next = end + moved;

    return at;
  }

  public breakTo(end: number, hasTime: (() => boolean) | null = null): boolean {
    while (this.next < end) {
      const starts: readonly number[] = this.breaker.startsOf(this.document.lineText(this.next));
      if (starts.length > 1)
        this.keep(this.next, starts);
      this.next++;
      if (hasTime?.() === false)
        break;
    }

    return this.next >= end;
  }

  private keep(line: number, starts: readonly number[]): void {
    this.lines.push(line - this.first);
    this.starts.push(starts);
  }

  public breakRest(hasTime: (() => boolean) | null = null): boolean {
    return this.breakTo(this.first + this.lineCount, hasTime);
  }

  public toChunk(): WrapChunk {
    return WrapChunk.broken(this.lineCount, this.lines, this.starts);
  }

  public toChunks(): readonly WrapChunk[] {
    if (this.lineCount <= 2 * Resources.wrapChunkLines)
      return [this.toChunk()];
    const chunks: WrapChunk[] = [];
    let at: number = 0;
    for (let first: number = 0; first < this.lineCount; first += Resources.wrapChunkLines) {
      const count: number = Math.min(Resources.wrapChunkLines, this.lineCount - first);
      const from: number = at;
      while ((this.lines[at] ?? this.lineCount) < first + count)
        at++;
      chunks.push(WrapChunk.broken(count, this.lines.slice(from, at).map(t => t - first), this.starts.slice(from, at)));
    }

    return chunks;
  }

  public static unbroken(lineCount: number): readonly WrapChunk[] {
    return Array.from({ length: Math.ceil(lineCount / Resources.wrapChunkLines) },
      (_, i) => WrapChunk.unbroken(Math.min(Resources.wrapChunkLines, lineCount - i * Resources.wrapChunkLines)));
  }
}
