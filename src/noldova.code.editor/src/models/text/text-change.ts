/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BinarySearchService, type IReadOnlyList } from "@noldova/context.collections";

import type { AppliedEdit } from "../editing/applied-edit.js";
import type { TextEdit } from "./text-edit.js";
import { TextPosition } from "./text-position.js";

export class TextChange {
  public readonly version: number;
  public readonly edits: IReadOnlyList<AppliedEdit>;

  public constructor(version: number, edits: IReadOnlyList<AppliedEdit>) {
    this.version = version;
    this.edits = edits;
  }

  public inverse(): IReadOnlyList<TextEdit> {
    return this.edits.select(t => t.inverse()).toList();
  }

  public map(position: TextPosition): TextPosition {
    const count: number = BinarySearchService.upperBoundBy(this.edits, position, t => t.oldRange.start, (a, b) => a.compareTo(b));
    if (count === 0)
      return position;
    const last: AppliedEdit = this.edits.get(count - 1);
    const from: TextPosition = last.oldRange.end;
    const to: TextPosition = last.newRange.end;
    if (position.compareTo(from) <= 0)
      return to;

    return new TextPosition(position.line + to.line - from.line, position.line === from.line ? position.column + to.column - from.column : position.column);
  }
}
