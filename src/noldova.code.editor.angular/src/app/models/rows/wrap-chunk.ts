/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "@noldova/code.editor";
import { BinarySearchService } from "@noldova/context.collections";

import { LayoutRow } from "./layout-row.ts";
import { LineBreaker } from "./line-breaker.ts";

export class WrapChunk {
  public readonly lineCount: number;
  public readonly isBroken: boolean;
  public readonly extra: number;
  public readonly lines: readonly number[];
  public readonly starts: readonly (readonly number[])[];
  private readonly before: readonly number[];
  private readonly tops: readonly number[];

  private constructor(lineCount: number, isBroken: boolean, lines: readonly number[], starts: readonly (readonly number[])[]) {
    const before: number[] = [];
    let extra: number = 0;
    for (const found of starts) {
      before.push(extra);
      extra += found.length - 1;
    }
    this.lineCount = lineCount;
    this.isBroken = isBroken;
    this.lines = lines;
    this.starts = starts;
    this.before = before;
    this.tops = before.map((t, i) => t + Required.at(lines, i));
    this.extra = extra;
  }

  public startsOf(line: number): readonly number[] {
    const at: number = BinarySearchService.floorIndex(this.lines, line);

    return this.lines[at] === line ? Required.at(this.starts, at) : LineBreaker.unbroken;
  }

  public extraBefore(line: number): number {
    return this.before[BinarySearchService.lowerBound(this.lines, line)] ?? this.extra;
  }

  public rowAt(row: number, first: number): LayoutRow {
    const at: number = BinarySearchService.upperBound(this.tops, row) - 1;
    if (at < 0)
      return new LayoutRow(first + row, null, 0);
    const line: number = first + Required.at(this.lines, at);
    const piece: number = row - Required.at(this.tops, at);
    const last: number = Required.at(this.starts, at).length - 1;

    return piece <= last ? new LayoutRow(line, null, 0, piece) : new LayoutRow(line + piece - last, null, 0);
  }

  public static unbroken(lineCount: number): WrapChunk {
    return new WrapChunk(lineCount, false, [], []);
  }

  public static broken(lineCount: number, lines: readonly number[], starts: readonly (readonly number[])[]): WrapChunk {
    return new WrapChunk(lineCount, true, lines, starts);
  }
}
