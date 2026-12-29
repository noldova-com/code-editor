/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ICaretRows, TextPosition } from "@noldova/code.editor";

export class HiddenRows implements ICaretRows {
  public goalOf(position: TextPosition): number {
    return position.column;
  }

  public moved(position: TextPosition): TextPosition {
    return position;
  }

  public standOf(position: TextPosition, isForward: boolean): TextPosition {
    return position.line !== 1 ? position : isForward ? new TextPosition(2, 0) : new TextPosition(0, 2);
  }
}
