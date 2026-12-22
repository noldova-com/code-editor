/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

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
    const plain: boolean = this.cells > 0 && Resources.cellTextPattern.test(text);
    let end: number = this.endOf(text, 0, plain);
    if (end === text.length)
      return LineBreaker.unbroken;
    const indent: number = text.length - text.trimStart().length;
    const starts: number[] = [0];
    while (end < text.length) {
      const start: number = LineBreaker.breakBefore(text, starts.at(-1) ?? 0, end, indent);
      starts.push(start);
      end = this.endOf(text, start, plain);
    }

    return starts;
  }

  private endOf(text: string, start: number, plain: boolean): number {
    if (plain)
      return Math.min(text.length, start + this.cells);
    const slice: string = text.slice(start, start + this.reach);
    const fitting: number = this.measure.columnWithin(slice, this.width);
    if (fitting === slice.length)
      return start + fitting;
    const cut: Intl.SegmentData | undefined = LineBreaker.graphemes.segment(slice).containing(fitting);
    const index: number = cut?.index ?? fitting;

    return start + (index > 0 ? index : cut?.segment.length ?? 1);
  }

  private static breakBefore(text: string, start: number, end: number, indent: number): number {
    for (let at: number = end; at > Math.max(start, indent); at--)
      if (Resources.breakAfterPattern.test(text.charAt(at - 1)))
        return at;

    return end;
  }
}
