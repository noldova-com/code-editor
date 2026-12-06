/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type CodeBarActionEvent, CodeDecorations, type CodeInsertedRows, CodeSpacer, type ICodeDecorations } from "@noldova/code.editor.angular";
import type { DiffSide, DocumentDiff, LineChange } from "@noldova/code.editor.diff";
import { type IReadOnlyList, List } from "@noldova/context.collections";
import { ArgumentException } from "@noldova/context.exceptions";

import { Resources } from "../../resources.ts";
import type { IDiffBars } from "../interfaces/i-diff-bars.ts";
import { ChangeBar } from "./change-bar.ts";
import { DiffBarActionEvent } from "./diff-bar-action-event.ts";
import { PlacedBar } from "./placed-bar.ts";

export class DiffBarRows {
  private readonly bars: IReadOnlyList<ChangeBar>;

  public constructor(diff: DocumentDiff, bars: IDiffBars | null) {
    this.bars = Object.isNull(bars) ? new List<ChangeBar>()
      : diff.changes.selectMany(change => bars.barsOf(change).select((bar, index) => new ChangeBar(`${change.index}:${index}`, change, bar))).toList();
  }

  public sideOf(side: DiffSide): ICodeDecorations {
    const rows: List<CodeInsertedRows> = new List<CodeInsertedRows>();
    for (const group of this.bars.groupBy(t => t.change)) {
      const change: LineChange = group.key;
      const own: IReadOnlyList<ChangeBar> = group.where(t => t.bar.side === side).toList();
      rows.addRange(own.select(t => t.placedAt(change.startOf(side))));
      const missing: number = group.count(t => t.bar.side !== side) - own.count();
      if (missing > 0)
        rows.add(new CodeSpacer(change.startOf(side), missing));
    }

    return new CodeDecorations(undefined, undefined, undefined, rows);
  }

  public inline(): ICodeDecorations {
    return new CodeDecorations(undefined, undefined, undefined, this.bars.select((t): CodeInsertedRows => t.placedAt(t.change.modifiedStart)).toList());
  }

  public static eventOf(event: CodeBarActionEvent): DiffBarActionEvent {
    if (!(event.bar instanceof PlacedBar))
      throw new ArgumentException(Resources.formatForeignBar(event.bar.id), Resources.eventParameter);

    return new DiffBarActionEvent(event.bar.change, event.bar.diffBar, event.action);
  }
}
