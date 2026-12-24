/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TextEdit } from "../text/text-edit.js";
import type { TextPosition } from "../text/text-position.js";

export class MappedEdit {
  public readonly edit: TextEdit;
  public readonly newEnd: TextPosition;
  public readonly lineDelta: number;

  public constructor(edit: TextEdit, newEnd: TextPosition, lineDelta: number) {
    this.edit = edit;
    this.newEnd = newEnd;
    this.lineDelta = lineDelta;
  }
}
