/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { AppliedEdit, TextRange } from "@noldova/code.editor";
import { LineAnchor, LineChange } from "@noldova/code.editor.diff";
import { type IReadOnlyList, List } from "@noldova/context.collections";

export class RandomLineChanges {
  private seed: number;

  public constructor(seed: number) {
    this.seed = seed;
  }

  // Up to five changes in order, at least a line apart, some with no lines on one side and some with anchors.
  public changes(): IReadOnlyList<LineChange> {
    const changes: List<LineChange> = new List<LineChange>();
    let original: number = this.next(4);
    let modified: number = original;
    for (let left: number = this.next(6); left > 0; left--) {
      const removed: number = this.next(4);
      const added: number = removed === 0 ? 1 + this.next(3) : this.next(4);
      changes.add(new LineChange(changes.count(), original, original + removed, modified, modified + added, this.anchors(original, original + removed, modified, modified + added)));
      const gap: number = 1 + this.next(4);
      original += removed + gap;
      modified += added + gap;
    }

    return changes;
  }

  // Up to five edits in order, some sharing a line; each takes the lines from its start to its end and puts others in their place.
  public edits(): IReadOnlyList<AppliedEdit> {
    const edits: List<AppliedEdit> = new List<AppliedEdit>();
    let line: number = this.next(4);
    for (let left: number = 1 + this.next(5); left > 0; left--) {
      const end: number = line + (this.next(2) === 0 ? 0 : this.next(4));
      const column: number = edits.count();
      edits.add(new AppliedEdit(TextRange.of(line, column, end, column), TextRange.of(line, column, line + this.next(4), column), "", "", 0));
      line = end + this.next(5);
    }

    return edits;
  }

  private anchors(original: number, originalEnd: number, modified: number, modifiedEnd: number): IReadOnlyList<LineAnchor> {
    const anchors: List<LineAnchor> = new List<LineAnchor>();
    let [left, right]: [number, number] = [original + this.next(3), modified + this.next(3)];
    while (left < originalEnd && right < modifiedEnd) {
      anchors.add(new LineAnchor(left, right));
      left += 1 + this.next(2);
      right += 1 + this.next(2);
    }

    return anchors;
  }

  private next(limit: number): number {
    this.seed = (this.seed * 1_103_515_245 + 12_345) % 2_147_483_648;

    return Math.floor(this.seed / 2_147_483_648 * limit);
  }
}
