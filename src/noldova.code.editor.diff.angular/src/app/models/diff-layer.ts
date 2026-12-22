/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { DiffSpan, TextRange } from "@noldova/code.editor";
import { type CodeGutterActions, CodeGutterMarker, type CodeInsertedRows, CodeLineDecoration, CodeRangeDecoration, CodeSpacer, type ICodeDecorations,
  type ICodeNumbering, LineIndex } from "@noldova/code.editor.angular";
import { DiffSide, type DocumentDiff, type LineChange } from "@noldova/code.editor.diff";
import { Enumerable, type IReadOnlyList, List } from "@noldova/context.collections";

import { Resources } from "../../resources.ts";
import { DiffMarks } from "./diff-marks.ts";
import type { PairedRows } from "./paired-rows.ts";

export class DiffLayer implements ICodeDecorations {
  public readonly rows: IReadOnlyList<CodeInsertedRows>;
  public readonly numbering: ICodeNumbering | null;
  private readonly diff: DocumentDiff;
  private readonly side: DiffSide;
  private readonly marks: DiffMarks;
  private readonly paired: PairedRows | null;
  private readonly index: LineIndex<LineChange>;
  private readonly background: string;
  private readonly current: string;
  private readonly change: string;
  private readonly currentChange: string;
  private readonly sign: string;
  private readonly number: string;
  private readonly edge: string;
  private readonly spaced: boolean;

  public constructor(diff: DocumentDiff, side: DiffSide, rows: IReadOnlyList<CodeInsertedRows> | null = null, numbering: ICodeNumbering | null = null,
    marks: DiffMarks = DiffMarks.none, paired: PairedRows | null = null) {
    const original: boolean = side === DiffSide.Original;
    this.diff = diff;
    this.side = side;
    this.marks = marks;
    this.paired = paired;
    this.numbering = numbering;
    this.index = new LineIndex<LineChange>(diff.changes, t => t.startOf(side), t => t.endOf(side));
    this.background = original ? Resources.removedBackground : Resources.addedBackground;
    this.current = original ? Resources.removedCurrent : Resources.addedCurrent;
    this.change = original ? Resources.removedChange : Resources.addedChange;
    this.currentChange = original ? Resources.removedChangeCurrent : Resources.addedChangeCurrent;
    this.sign = original ? Resources.removedSign : Resources.addedSign;
    this.number = original ? Resources.removedColor : Resources.addedNumber;
    this.edge = original ? Resources.removedEdge : Resources.addedEdge;
    this.spaced = Object.isNull(rows);
    this.rows = rows ?? this.spacers();
  }

  public linesIn(start: number, end: number): IReadOnlyList<CodeLineDecoration> {
    if (this.hasEmptySide())
      return new List<CodeLineDecoration>();

    return this.index.overlapping(start, end)
      .select(t => new CodeLineDecoration(t.startOf(this.side), t.endOf(this.side) - t.startOf(this.side), this.marks.isCurrent(t) ? this.current : this.background))
      .toList();
  }

  public rangesIn(start: number, end: number): IReadOnlyList<CodeRangeDecoration> {
    if (this.hasEmptySide())
      return new List<CodeRangeDecoration>();

    return this.index.overlapping(start, end)
      .selectMany(t => this.rangesOf(t).where(range => range.start.line < end && range.end.line >= start)
        .select(range => new CodeRangeDecoration(range, this.marks.isCurrent(t) ? this.currentChange : this.change)))
      .toList();
  }

  public markersIn(start: number, end: number): IReadOnlyList<CodeGutterMarker> {
    return this.index.overlapping(start, end)
      .selectMany(t => {
        const first: number = Math.max(start, t.startOf(this.side));

        return Enumerable.range(first, Math.min(end, t.endOf(this.side)) - first).select(line => this.markerOf(t, line));
      })
      .toList();
  }

  private hasEmptySide(): boolean {
    return this.diff.original.length === 0 || this.diff.modified.length === 0;
  }

  private rangesOf(change: LineChange): IReadOnlyList<TextRange> {
    return this.side === DiffSide.Original ? this.diff.rangesOf(change).original : this.diff.rangesOf(change).modified;
  }

  private markerOf(change: LineChange, line: number): CodeGutterMarker {
    const actions: CodeGutterActions | null = line === change.startOf(this.side) && !this.startsBlank(change) ? this.marks.actionsAt(change, this.side) : null;
    return new CodeGutterMarker(line, this.sign, this.number, this.edge, true, actions, Object.isNull(actions) ? this.marks.groupOf(change) : null);
  }

  private spacers(): IReadOnlyList<CodeInsertedRows> {
    const original: boolean = this.side === DiffSide.Original;

    return this.diff.changes
      .selectMany(change => change.sections.selectMany(t => {
        const start: number = original ? t.originalStart : t.modifiedStart;
        const end: number = original ? t.originalEnd : t.modifiedEnd;
        const missing: number = (t.originalEnd - t.originalStart - (t.modifiedEnd - t.modifiedStart)) * (original ? -1 : 1);

        return missing > 0 ? [new CodeSpacer(end, this.rowsBeside(t, missing), null, null, null, this.spacerMarkerOf(change, start === end))] : [];
      }))
      .toList();
  }

  private rowsBeside(section: DiffSpan, missing: number): number {
    if (Object.isNull(this.paired))
      return missing;
    const original: boolean = this.side === DiffSide.Original;
    const end: number = original ? section.modifiedEnd : section.originalEnd;

    return this.paired.rowsOf(original ? DiffSide.Modified : DiffSide.Original, end - missing, end);
  }

  private startsBlank(change: LineChange): boolean {
    const first: DiffSpan = change.sections.first();

    return this.spaced && (this.side === DiffSide.Original ? first.originalStart === first.originalEnd : first.modifiedStart === first.modifiedEnd);
  }

  private spacerMarkerOf(change: LineChange, first: boolean): CodeGutterMarker | null {
    const actions: CodeGutterActions | null = first ? this.marks.actionsAt(change, this.side) : null;
    const group: CodeGutterActions | null = this.marks.groupOf(change);

    return Object.isNull(group) ? null
      : new CodeGutterMarker(change.startOf(this.side), Resources.empty, this.number, null, false, actions, Object.isNull(actions) ? group : null);
  }
}
