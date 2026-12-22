/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Required } from "@noldova/code.editor";

import { Resources } from "../../../resources.ts";
import type { TextMeasure } from "../text-measure.ts";

export class LineBreaker {
  public static readonly unbroken: readonly number[] = [0];
  private static readonly graphemes: Intl.Segmenter = new Intl.Segmenter();
  private readonly measure: TextMeasure;
  private readonly width: number;
  private readonly cells: number;
  private readonly reach: number;

  public constructor(measure: TextMeasure, width: number) {
    this.measure = measure;
    this.width = width;
    this.cells = Object.isNull(measure.cellWidth) ? 0 : Math.max(1, Math.floor(width / measure.cellWidth + Resources.measureTolerance));
    this.reach = Resources.breakReachCells * Math.ceil(width / measure.spaceWidth + 1);
  }

  public startsOf(text: string): readonly number[] {
    const endOf: (start: number) => number = this.endFinderOf(text);
    let end: number = endOf(0);
    if (end === text.length)
      return LineBreaker.unbroken;
    const indent: number = text.length - text.trimStart().length;
    const starts: number[] = [0];
    let start: number = 0;
    while (end < text.length) {
      start = LineBreaker.breakBefore(text, start, end, indent);
      starts.push(start);
      end = endOf(start);
    }

    return starts;
  }

  private endFinderOf(text: string): (start: number) => number {
    if (this.cells > 0 && Resources.cellTextPattern.test(text))
      return t => Math.min(text.length, t + this.cells);
    if (this.cells > 0 && Resources.letterTextPattern.test(text))
      return t => this.letterEndOf(text, t);

    return t => this.measuredEndOf(text, t);
  }

  private letterEndOf(text: string, start: number): number {
    let width: number = 0;
    let column: number = 0;
    for (let at: number = start; at < text.length; at++) {
      const letter: string = text.charAt(at);
      const isTab: boolean = letter === Resources.tab;
      const columns: number = isTab ? this.measure.tabSize - column % this.measure.tabSize : 1;
      width += columns * this.measure.letterWidth(isTab ? Resources.space : letter);
      if (width > this.width + Resources.measureTolerance)
        return Math.max(at, start + 1);
      column += columns;
    }

    return text.length;
  }

  private measuredEndOf(text: string, start: number): number {
    let reach: number = this.reach;
    let slice: string = text.slice(start, start + reach);
    let fitting: number = this.measure.columnWithin(slice, this.width);
    while (fitting === slice.length) {
      if (start + fitting === text.length)
        return text.length;
      reach *= 2;
      slice = text.slice(start, start + reach);
      fitting = this.measure.columnWithin(slice, this.width);
    }
    const cut: Intl.SegmentData = Required.value(LineBreaker.graphemes.segment(slice).containing(fitting));

    return start + (cut.index > 0 ? cut.index : Required.value(LineBreaker.graphemes.segment(text.slice(start)).containing(0)).segment.length);
  }

  private static breakBefore(text: string, start: number, end: number, indent: number): number {
    for (let at: number = end; at > Math.max(start, indent); at--)
      if (Resources.breakAfterPattern.test(text.charAt(at - 1)))
        return at;

    return end;
  }
}
