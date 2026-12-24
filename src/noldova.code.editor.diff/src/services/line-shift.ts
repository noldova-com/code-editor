/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Required } from "@noldova/code.editor";
import { BinarySearchService } from "@noldova/context.collections";

import type { EditedLines } from "../models/edited-lines.js";

// Tells by how many lines the edits of one change, given from first to last, move a line.
export class LineShift {
  private readonly edits: readonly EditedLines[];
  private readonly ends: readonly number[];
  private readonly totals: readonly number[];

  public constructor(edits: readonly EditedLines[]) {
    const totals: number[] = [0];
    for (const edit of edits)
      totals.push(Required.at(totals, totals.length - 1) + edit.delta);
    this.edits = edits;
    this.ends = edits.map(t => t.end);
    this.totals = totals;
  }

  public at(line: number): number {
    return Required.at(this.totals, this.editsBefore(line));
  }

  // Whether the line's place is lost: it is inside an edit that adds or removes lines.
  public loses(line: number): boolean {
    const edit: EditedLines | undefined = this.edits[this.editsBefore(line)];

    return !Object.isUndefined(edit) && edit.delta !== 0 && edit.start < line;
  }

  private editsBefore(line: number): number {
    return BinarySearchService.upperBound(this.ends, line);
  }
}
