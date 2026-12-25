/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TopRow } from "./top-row.ts";

export class CodePlace {
  public readonly line: number;
  public readonly isBlank: boolean;

  /** @internal */
  public readonly top: TopRow;

  /** @internal */
  public readonly rest: number;

  /** @internal */
  public readonly left: number;

  private constructor(top: TopRow, line: number, isBlank: boolean, rest: number, left: number) {
    this.line = line;
    this.isBlank = isBlank;
    this.top = top;
    this.rest = rest;
    this.left = left;
  }

  /** @internal */
  public static of(top: TopRow, lineCount: number, rest: number, left: number): CodePlace {
    const line: number = Math.min(top.line, lineCount - 1);

    return top.isBlank ? new CodePlace(TopRow.ofLine(line), line, true, 0, left) : new CodePlace(top, line, false, rest, left);
  }
}
