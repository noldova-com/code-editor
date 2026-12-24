/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AppliedEdit } from "../editing/applied-edit.js";
import { Required } from "../../services/required.js";
import type { TextChange } from "./text-change.js";

// Edits that share a line are one region: a line belongs to one region only.
export class ChangedLines {
  public readonly start: number;
  public readonly removed: number;
  public readonly added: number;

  private constructor(first: AppliedEdit, last: AppliedEdit) {
    this.start = first.oldRange.start.line;
    this.removed = last.oldRange.end.line - this.start + 1;
    this.added = last.newRange.end.line - first.newRange.start.line + 1;
  }

  public static of(change: TextChange): readonly ChangedLines[] {
    const edits: readonly AppliedEdit[] = change.edits.toArray();
    const regions: ChangedLines[] = [];
    let first: AppliedEdit = Required.at(edits, 0);
    let last: AppliedEdit = first;
    for (const edit of edits) {
      if (edit.oldRange.start.line > last.oldRange.end.line) {
        regions.push(new ChangedLines(first, last));
        first = edit;
      }
      last = edit;
    }
    regions.push(new ChangedLines(first, last));

    return regions;
  }

  public get end(): number {
    return this.start + this.removed;
  }

  public get delta(): number {
    return this.added - this.removed;
  }
}
