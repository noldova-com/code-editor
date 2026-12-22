/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../../resources.ts";

export class RowPiece {
  public readonly start: number;
  public readonly end: number;
  public readonly index: number;
  public readonly isLast: boolean;
  public readonly isBlank: boolean;

  private constructor(start: number, end: number, index: number, isLast: boolean, isBlank: boolean) {
    this.start = start;
    this.end = end;
    this.index = index;
    this.isLast = isLast;
    this.isBlank = isBlank;
  }

  public columnOf(text: string, column: number): number {
    const inside: number = Math.min(this.end, Math.max(this.start, column));
    if (this.isLast || inside < this.end)
      return inside;
    const before: number = this.end - 1;

    return before > this.start && Resources.lowSurrogatePattern.test(text.charAt(before)) ? before - 1 : before;
  }

  public static at(starts: readonly number[], index: number, length: number): RowPiece {
    const start: number | undefined = starts[index];

    return Object.isUndefined(start) ? new RowPiece(length, length, index, true, true)
      : new RowPiece(start, starts[index + 1] ?? length, index, index === starts.length - 1, false);
  }

  public static holding(starts: readonly number[], column: number, length: number): RowPiece {
    return RowPiece.at(starts, starts.findLastIndex(t => t <= column), length);
  }
}
