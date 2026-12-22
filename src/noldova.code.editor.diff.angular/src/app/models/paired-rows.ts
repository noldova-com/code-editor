/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { DiffSpan } from "@noldova/code.editor";
import { DiffSide, type DocumentDiff } from "@noldova/code.editor.diff";

export class PairedRows {
  public readonly original: ReadonlyMap<number, number>;
  public readonly modified: ReadonlyMap<number, number>;
  private readonly sections: readonly DiffSpan[];
  private readonly originalRows: ReadonlyMap<number, number>;
  private readonly modifiedRows: ReadonlyMap<number, number>;

  public constructor(diff: DocumentDiff, originalRows: ReadonlyMap<number, number>, modifiedRows: ReadonlyMap<number, number>) {
    this.sections = diff.changes.selectMany(t => t.sections).toArray();
    this.originalRows = originalRows;
    this.modifiedRows = modifiedRows;
    this.original = this.leastOf(DiffSide.Original);
    this.modified = this.leastOf(DiffSide.Modified);
  }

  public rowsOf(side: DiffSide, start: number, end: number): number {
    const rows: ReadonlyMap<number, number> = this.countsOf(side);
    let count: number = 0;
    for (let line: number = start; line < end; line++)
      count += rows.get(line) ?? 1;

    return count;
  }

  private leastOf(side: DiffSide): ReadonlyMap<number, number> {
    const other: DiffSide = side === DiffSide.Original ? DiffSide.Modified : DiffSide.Original;
    const own: ReadonlyMap<number, number> = this.countsOf(side);
    const least: Map<number, number> = new Map<number, number>();
    for (const [line, rows] of this.countsOf(other)) {
      const beside: number | null = this.lineBeside(other, line);
      if (!Object.isNull(beside) && rows > (own.get(beside) ?? 1))
        least.set(beside, rows);
    }

    return least;
  }

  private countsOf(side: DiffSide): ReadonlyMap<number, number> {
    return side === DiffSide.Original ? this.originalRows : this.modifiedRows;
  }

  private lineBeside(side: DiffSide, line: number): number | null {
    const original: boolean = side === DiffSide.Original;
    let low: number = 0;
    let high: number = this.sections.length;
    while (low < high) {
      const middle: number = Math.floor((low + high) / 2);
      const section: DiffSpan | undefined = this.sections[middle];
      if (!Object.isUndefined(section) && (original ? section.originalStart : section.modifiedStart) <= line)
        low = middle + 1;
      else
        high = middle;
    }
    const section: DiffSpan | undefined = this.sections[low - 1];
    if (Object.isUndefined(section))
      return line;
    const start: number = original ? section.originalStart : section.modifiedStart;
    const end: number = original ? section.originalEnd : section.modifiedEnd;
    const besideStart: number = original ? section.modifiedStart : section.originalStart;
    const besideEnd: number = original ? section.modifiedEnd : section.originalEnd;
    if (line >= end)
      return besideEnd + line - end;

    return besideStart + line - start < besideEnd ? besideStart + line - start : null;
  }
}
