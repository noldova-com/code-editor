/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AppliedEdit } from "@noldova/code.editor";

export class EditedLines {
  public readonly start: number;
  public readonly end: number;
  public readonly delta: number;

  public constructor(edit: AppliedEdit) {
    this.start = edit.oldRange.start.line;
    this.end = edit.oldRange.end.line + 1;
    this.delta = edit.newRange.end.line - edit.newRange.start.line - (edit.oldRange.end.line - edit.oldRange.start.line);
  }
}
