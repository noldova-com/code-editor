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
  public length: number;
  private source: string | null;
  private starts: readonly number[] = [];
  private textEnds: readonly number[] = [];
  private lineTexts: string[];
  private lineEndings: string[];
  private count: number;

  private constructor(source: string | null, count: number, texts: string[], endings: string[]) {
    this.source = source;
    this.lineTexts = texts;
    this.lineEndings = endings;
    this.count = count;
    this.length = Object.isNull(source) ? LineChunk.measure(texts, endings) : source.length;
  }

  public static ofLines(texts: string[], endings: string[]): LineChunk {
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

  // The replacements stand in the order of their lines, none touching a line of another.
  public replace(replacements: readonly LineReplacement[]): void {
    this.split();
    const texts: string[] = [];
    const endings: string[] = [];
    let line: number = 0;
    for (const replacement of replacements) {
      for (; line < replacement.start; line++) {
        texts.push(Required.at(this.lineTexts, line));
        endings.push(Required.at(this.lineEndings, line));
      }
      for (const text of replacement.texts)
        texts.push(text);
      for (const ending of replacement.endings)
        endings.push(ending);
      line = replacement.end;
    }
    this.lineTexts = texts.concat(this.lineTexts.slice(line));
    this.lineEndings = endings.concat(this.lineEndings.slice(line));
    this.count = this.lineTexts.length;
    this.length = LineChunk.measure(this.lineTexts, this.lineEndings);
    this.starts = [];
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
