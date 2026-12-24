/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IReadOnlyList } from "@noldova/context.collections";

import { MappedEdit } from "../../models/editing/mapped-edit.js";
import { LineSplit } from "../../models/text/line-split.js";
import type { TextEdit } from "../../models/text/text-edit.js";
import { TextPosition } from "../../models/text/text-position.js";
import { Required } from "../required.js";

export class PositionMapper {
  private readonly edits: readonly MappedEdit[];

  public constructor(edits: IReadOnlyList<TextEdit>) {
    const mapped: MappedEdit[] = [];
    let last: MappedEdit | null = null;
    for (const edit of edits.orderBy(t => t.range.start, (a, b) => a.compareTo(b))) {
      last = PositionMapper.after(last, edit);
      mapped.push(last);
    }
    this.edits = mapped;
  }

  public map(position: TextPosition): TextPosition {
    const last: MappedEdit | null = this.lastFrom(position);
    if (Object.isNull(last))
      return position;

    return position.compareTo(last.edit.range.end) < 0 ? last.newEnd : PositionMapper.shifted(position, last);
  }

  private static after(previous: MappedEdit | null, edit: TextEdit): MappedEdit {
    const start: TextPosition = Object.isNull(previous) ? edit.range.start : PositionMapper.shifted(edit.range.start, previous);
    const { texts }: LineSplit = LineSplit.of(edit.text);
    const breaks: number = texts.count() - 1;
    const length: number = texts.get(breaks).length;
    const newEnd: TextPosition = new TextPosition(start.line + breaks, breaks === 0 ? start.column + length : length);

    return new MappedEdit(edit, newEnd, newEnd.line - edit.range.end.line);
  }

  private static shifted(position: TextPosition, last: MappedEdit): TextPosition {
    const { end } = last.edit.range;

    return new TextPosition(position.line + last.lineDelta, position.line === end.line ? position.column + last.newEnd.column - end.column : position.column);
  }

  private lastFrom(position: TextPosition): MappedEdit | null {
    let low: number = 0;
    let high: number = this.edits.length;
    while (low < high) {
      const middle: number = Math.floor((low + high) / 2);
      if (Required.at(this.edits, middle).edit.range.start.compareTo(position) <= 0)
        low = middle + 1;
      else
        high = middle;
    }

    return low === 0 ? null : Required.at(this.edits, low - 1);
  }
}
