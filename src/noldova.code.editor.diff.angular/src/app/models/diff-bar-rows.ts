/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CodeBar, type CodeBarActionEvent, CodeDecorations, type CodeInsertedRows, CodeSpacer, type ICodeDecorations } from "@noldova/code.editor.angular";
import type { DiffSide, DocumentDiff, LineChange } from "@noldova/code.editor.diff";
import { Dictionary, type IReadOnlyList, KeyValuePair, List } from "@noldova/context.collections";

import type { IDiffBars } from "../interfaces/i-diff-bars.ts";
import type { DiffBar } from "./diff-bar.ts";
import { DiffBarActionEvent } from "./diff-bar-action-event.ts";
import { PlacedBar } from "./placed-bar.ts";

export class DiffBarRows {
  private readonly placed: IReadOnlyList<PlacedBar>;
  private readonly byId: Dictionary<string, PlacedBar>;

  public constructor(diff: DocumentDiff, bars: IDiffBars | null) {
    this.placed = Object.isNull(bars) ? new List<PlacedBar>()
      : diff.changes.selectMany(change => bars.barsOf(change).select((bar, index) => new PlacedBar(`${change.index}:${index}`, change, bar))).toList();
    this.byId = new Dictionary<string, PlacedBar>(this.placed.select(t => new KeyValuePair(t.id, t)));
  }

  public sideOf(side: DiffSide): ICodeDecorations {
    const rows: List<CodeInsertedRows> = new List<CodeInsertedRows>();
    for (const group of this.placed.groupBy(t => t.change)) {
      const change: LineChange = group.key;
      const own: IReadOnlyList<PlacedBar> = group.where(t => t.bar.side === side).toList();
      rows.addRange(own.select(t => DiffBarRows.rowOf(t, change.startOf(side))));
      const missing: number = group.count(t => t.bar.side !== side) - own.count();
      if (missing > 0)
        rows.add(new CodeSpacer(change.startOf(side), missing));
    }

    return new CodeDecorations(undefined, undefined, undefined, rows);
  }

  public inline(): ICodeDecorations {
    return new CodeDecorations(undefined, undefined, undefined, this.placed.select(t => DiffBarRows.rowOf(t, t.change.modifiedStart)).toList());
  }

  public eventOf(event: CodeBarActionEvent): DiffBarActionEvent {
    const placed: PlacedBar = this.byId.get(event.bar.id);

    return new DiffBarActionEvent(placed.change, placed.bar, event.action);
  }

  private static rowOf(placed: PlacedBar, line: number): CodeInsertedRows {
    const bar: DiffBar = placed.bar;

    return new CodeBar(placed.id, line, bar.note, bar.icon, bar.actions, bar.background, bar.color);
  }
}
