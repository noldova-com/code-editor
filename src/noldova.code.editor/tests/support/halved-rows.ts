/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ICaretRows, TextPosition } from "@noldova/code.editor";

export class HalvedRows implements ICaretRows {
  private static readonly WIDTH: number = 4;

  public goalOf(position: TextPosition): number {
    return position.column % HalvedRows.WIDTH;
  }

  public moved(position: TextPosition, rows: number, goal: number): TextPosition {
    const row: number = this.rowOf(position) + rows;
    const line: number = [0, 0, 1, 2, 2][row] ?? 0;

    return new TextPosition(line, (row - (line === 0 ? 0 : line + 1)) * HalvedRows.WIDTH + goal);
  }

  private rowOf(position: TextPosition): number {
    return Math.floor(position.column / HalvedRows.WIDTH) + (position.line === 0 ? 0 : position.line + 1);
  }
}
