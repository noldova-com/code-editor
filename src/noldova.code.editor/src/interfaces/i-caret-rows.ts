/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TextPosition } from "../models/text/text-position.js";

export interface ICaretRows {
  goalOf(position: TextPosition): number;

  moved(position: TextPosition, rows: number, goal: number): TextPosition;

  standOf?(position: TextPosition, isForward: boolean): TextPosition;
}
