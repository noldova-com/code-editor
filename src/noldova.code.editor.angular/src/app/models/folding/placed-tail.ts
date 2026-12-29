/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TextRange } from "@noldova/code.editor";

import type { TextMeasure } from "../text-measure.ts";
import type { CodeTail } from "./code-tail.ts";

// Where a row shows a closed fold's closing line, which a wrapped view cuts at its room.
export class PlacedTail {
  public readonly tail: CodeTail;
  private readonly left: number;
  private readonly room: number;

  public constructor(tail: CodeTail, left: number, room: number) {
    this.tail = tail;
    this.left = left;
    this.room = room;
  }

  // Whether the range holds the whole closing line, as far as it is shown.
  public isIn(range: TextRange): boolean {
    return range.start.compareTo(this.tail.start) <= 0 && range.end.compareTo(this.tail.end) >= 0;
  }

  // How far into the row a column of the closing line stands.
  public x(column: number, measure: TextMeasure): number {
    return this.left + Math.min(measure.x(this.tail.text, column - this.tail.start.column), this.room);
  }
}
