/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { BinarySearchService } from "@noldova/context.collections";

import { Resources } from "../../resources.js";
import { Required } from "../../services/required.js";
import type { LineReplacement } from "./line-replacement.js";

export class LineChunk {
  public readonly length: number;
  private source: string | null;
  private starts: readonly number[] = [];
  private textEnds: readonly number[] = [];
  private lineTexts: readonly string[];
  private lineEndings: readonly string[];
  private readonly count: number;

  private constructor(source: string | null, count: number, texts: readonly string[], endings: readonly string[]) {
    this.source = source;
    this.lineTexts = texts;
    this.lineEndings = endings;
    this.count = count;
    this.length = Object.isNull(source) ? LineChunk.measure(texts, endings) : source.length;
  }

  public static ofLines(texts: readonly string[], endings: readonly string[]): LineChunk {
    return new LineChunk(null, texts.length, texts, endings);
  }

  public static ofSource(source: string, lineCount: number): LineChunk {
    return new LineChunk(source, lineCount, [], []);
  }

  public get lineCount(): number {
    return this.count;
  }

  public get texts(): readonly string[] {
    this.split();

    return this.lineTexts;
  }

  public get endings(): readonly string[] {
    this.split();

    return this.lineEndings;
  }

  public textAt(line: number): string {
    if (Object.isNull(this.source))
      return Required.at(this.lineTexts, line);
    this.index(this.source);

    return this.source.slice(Required.at(this.starts, line), Required.at(this.textEnds, line));
  }

  public endingAt(line: number): string {
    if (Object.isNull(this.source))
      return Required.at(this.lineEndings, line);
    this.index(this.source);

    return this.source.slice(Required.at(this.textEnds, line), Required.at(this.starts, line + 1));
  }

  public text(): string {
    return Object.isNull(this.source) ? this.linesText(0, this.count) : this.source;
  }

  public linesText(from: number, to: number): string {
    if (!Object.isNull(this.source)) {
      this.index(this.source);

      return this.source.slice(Required.at(this.starts, from), Required.at(this.starts, to));
    }
    const parts: string[] = [];
    for (let index = from; index < to; index++)
      parts.push(Required.at(this.lineTexts, index), Required.at(this.lineEndings, index));

    return parts.join(String.empty);
  }

  public part(from: number, to: number): LineChunk {
    return from === 0 && to === this.count ? this : LineChunk.ofLines(this.texts.slice(from, to), this.endings.slice(from, to));
  }

  public withFirstLine(text: string): LineChunk {
    return LineChunk.ofLines([text, ...this.texts.slice(1)], this.endings);
  }

  public joined(next: LineChunk): LineChunk {
    return LineChunk.ofLines(this.texts.concat(next.texts), this.endings.concat(next.endings));
  }

  // The lines with the replacements in their place, as one chunk, or as more where a replacement brings lines enough for chunks of their own.
  // The replacements stand in the order of their lines, none touching a line of another.
  public replace(replacements: readonly LineReplacement[]): readonly LineChunk[] {
    const chunks: LineChunk[] = [];
    let texts: string[] = [];
    let endings: string[] = [];
    let line: number = 0;
    for (const replacement of replacements) {
      for (; line < replacement.start; line++) {
        texts.push(Required.at(this.texts, line));
        endings.push(Required.at(this.endings, line));
      }
      for (const lines of replacement.lines)
        if (lines.lineCount < Resources.smallChunkLines) {
          texts.push(...lines.texts);
          endings.push(...lines.endings);
        }
        else {
          if (texts.length > 0)
            chunks.push(LineChunk.ofLines(texts, endings));
          chunks.push(lines);
          texts = [];
          endings = [];
        }
      line = replacement.end;
    }
    chunks.push(LineChunk.ofLines(texts.concat(this.texts.slice(line)), endings.concat(this.endings.slice(line))));

    return chunks;
  }

  public offsetOf(line: number): number {
    this.locate();

    return Required.at(this.starts, line);
  }

  public lineAt(offset: number): number {
    this.locate();

    return Math.min(BinarySearchService.floorIndex(this.starts, offset), this.count - 1);
  }

  private locate(): void {
    if (!Object.isNull(this.source)) {
      this.index(this.source);

      return;
    }
    if (this.starts.length > 0)
      return;
    const starts: number[] = [0];
    let start: number = 0;
    for (let index = 0; index < this.count; index++) {
      start += Required.at(this.lineTexts, index).length + Required.at(this.lineEndings, index).length;
      starts.push(start);
    }
    this.starts = starts;
  }

  private split(): void {
    if (Object.isNull(this.source))
      return;
    const texts: string[] = [];
    const endings: string[] = [];
    for (let index = 0; index < this.count; index++) {
      texts.push(this.textAt(index));
      endings.push(this.endingAt(index));
    }
    this.lineTexts = texts;
    this.lineEndings = endings;
    this.textEnds = [];
    this.source = null;
  }

  private index(source: string): void {
    if (this.starts.length > 0)
      return;
    const starts: number[] = [];
    const textEnds: number[] = [];
    let start: number = 0;
    let feed: number = source.indexOf(Resources.lineFeed);
    let carriage: number = source.indexOf(Resources.carriageReturn);
    while (feed !== -1 || carriage !== -1) {
      const at: number = carriage === -1 || (feed !== -1 && feed < carriage) ? feed : carriage;
      const ending: string = at === feed ? Resources.lineFeed : feed === at + 1 ? Resources.carriageReturnLineFeed : Resources.carriageReturn;
      starts.push(start);
      textEnds.push(at);
      start = at + ending.length;
      if (feed !== -1 && feed < start)
        feed = source.indexOf(Resources.lineFeed, start);
      if (carriage !== -1 && carriage < start)
        carriage = source.indexOf(Resources.carriageReturn, start);
    }
    if (textEnds.length < this.count) {
      starts.push(start);
      textEnds.push(source.length);
    }
    starts.push(source.length);
    this.starts = starts;
    this.textEnds = textEnds;
  }

  private static measure(texts: readonly string[], endings: readonly string[]): number {
    let length: number = 0;
    for (const text of texts)
      length += text.length;
    for (const ending of endings)
      length += ending.length;

    return length;
  }
}
