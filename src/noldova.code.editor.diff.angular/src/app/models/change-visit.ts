/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TextPosition } from "@noldova/code.editor";
import type { DiffSide, LineChange } from "@noldova/code.editor.diff";

export class ChangeVisit {
  public readonly side: DiffSide;
  public readonly change: LineChange;
  public readonly caret: TextPosition;

  public constructor(side: DiffSide, change: LineChange, caret: TextPosition) {
    this.side = side;
    this.change = change;
    this.caret = caret;
  }
}
