/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { TextChange } from "@noldova/code.editor";
import { BinarySearchService, type IReadOnlyList, List } from "@noldova/context.collections";

import { DiffSide } from "../enums/diff-side.js";
import { EditedLines } from "../models/edited-lines.js";
import type { LineAnchor } from "../models/line-anchor.js";
import { LineChange } from "../models/line-change.js";
import { LineChangeGroup } from "../models/line-change-group.js";
import { LineShift } from "./line-shift.js";

export class ChangeMapper {
  // Joins the edited lines with the changes they overlap, all in the lines before the edits, and moves the result once.
  public static through(changes: IReadOnlyList<LineChange>, change: TextChange, side: DiffSide): IReadOnlyList<LineChange> {
    const edits: readonly EditedLines[] = change.edits.orderBy(t => t.oldRange.start, (a, b) => a.compareTo(b)).select(t => new EditedLines(t)).toArray();
    const other: DiffSide = ChangeMapper.otherThan(side);
    const parts: Iterable<LineChange> = changes.concat(edits.map(t => ChangeMapper.facing(changes, t, side)))
      .orderBy(t => t.startOf(side))
      .thenBy(t => t.startOf(other));
    const shift: LineShift = new LineShift(edits);

    return new List<LineChange>(ChangeMapper.joined(parts).map((t, i) => ChangeMapper.moved(i, t, shift, side)));
  }

  private static joined(parts: Iterable<LineChange>): readonly LineChangeGroup[] {
    const groups: LineChangeGroup[] = [];
    for (const part of parts) {
      let group: LineChangeGroup = new LineChangeGroup(part);
      for (let last: LineChangeGroup | undefined = groups.at(-1); !Object.isUndefined(last) && last.overlaps(group); last = groups.at(-1)) {
        last.add(group);
        group = last;
        groups.pop();
      }
      groups.push(group);
    }

    return groups;
  }

  private static moved(index: number, group: LineChangeGroup, shift: LineShift, side: DiffSide): LineChange {
    const other: DiffSide = ChangeMapper.otherThan(side);
    const start: number = group.lines.startOf(side);
    const end: number = group.lines.endOf(side);
    const anchors: List<LineAnchor> = new List<LineAnchor>(group.anchors.filter(t => !shift.loses(t.on(side))).map(t => t.movedBy(shift.at(t.on(side)), side)));

    return ChangeMapper.make(index, side, start + shift.at(start), end + shift.at(end), group.lines.startOf(other), group.lines.endOf(other), anchors);
  }

  // The edited lines as a change: with the lines that face them on the other side.
  private static facing(changes: IReadOnlyList<LineChange>, edit: EditedLines, side: DiffSide): LineChange {
    return ChangeMapper.make(0, side, edit.start, edit.end, ChangeMapper.otherStart(changes, edit.start, side), ChangeMapper.otherEnd(changes, edit.end, side));
  }

  private static otherStart(changes: IReadOnlyList<LineChange>, line: number, side: DiffSide): number {
    const before: LineChange | undefined = changes.tryGet(BinarySearchService.upperBoundBy(changes, line, t => t.startOf(side)) - 1);
    if (Object.isUndefined(before))
      return line;
    const other: DiffSide = ChangeMapper.otherThan(side);

    return line < before.endOf(side) ? before.startOf(other) : line - before.endOf(side) + before.endOf(other);
  }

  private static otherEnd(changes: IReadOnlyList<LineChange>, line: number, side: DiffSide): number {
    const before: LineChange | undefined = changes.tryGet(BinarySearchService.lowerBoundBy(changes, line, t => t.startOf(side)) - 1);
    if (Object.isUndefined(before))
      return line;
    const other: DiffSide = ChangeMapper.otherThan(side);

    return line <= before.endOf(side) ? before.endOf(other) : line - before.endOf(side) + before.endOf(other);
  }

  private static otherThan(side: DiffSide): DiffSide {
    return side === DiffSide.Original ? DiffSide.Modified : DiffSide.Original;
  }

  private static make(index: number, side: DiffSide, start: number, end: number, otherStart: number, otherEnd: number,
    anchors: IReadOnlyList<LineAnchor> = new List<LineAnchor>()): LineChange {
    return side === DiffSide.Original
      ? new LineChange(index, start, end, otherStart, otherEnd, anchors)
      : new LineChange(index, otherStart, otherEnd, start, end, anchors);
  }
}
