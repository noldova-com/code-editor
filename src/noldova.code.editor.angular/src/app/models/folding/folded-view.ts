/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { TextDocument, TextSelection } from "@noldova/code.editor";
import type { IReadOnlyList } from "@noldova/context.collections";

import type { CodeFold } from "./code-fold.ts";
import type { FoldedRows } from "./folded-rows.ts";

// What a view shows of its folds and selections at one time. An end of a selection is out of place where a closed fold hides it, but for a selection that holds all the hidden
// lines and ends in view.
export class FoldedView {
  public readonly document: TextDocument;
  public readonly folds: IReadOnlyList<CodeFold>;
  public readonly rows: FoldedRows | null;
  public readonly selections: IReadOnlyList<TextSelection>;
  // The closed folds that hide an end out of place, for their owner to open.
  public readonly over: readonly CodeFold[];
  private readonly misplaced: ReadonlySet<TextSelection>;

  public constructor(document: TextDocument, folds: IReadOnlyList<CodeFold>, rows: FoldedRows | null, selections: IReadOnlyList<TextSelection>) {
    this.document = document;
    this.folds = folds;
    this.rows = rows;
    this.selections = selections;
    this.misplaced = new Set<TextSelection>(Object.isNull(rows) ? [] : selections.where(t => !rows.shownOf(t).equals(t)));
    this.over = this.misplaced.size === 0 ? [] : folds.where(t => t.headed && t.collapsed && [...this.misplaced].some(u => FoldedView.endsIn(t, u))).toArray();
  }

  // The selections, shortened to what stays in view where a fold closed over them. One an action brought into a closed fold stays, as it waits for that fold to open.
  public keptSince(before: FoldedView | null): IReadOnlyList<TextSelection> {
    const rows: FoldedRows | null = this.rows;
    if (Object.isNull(rows) || before?.folds === this.folds)
      return this.selections;

    return this.selections.select(t => before?.awaits(t, this.selections) === true ? t : rows.shownOf(t)).toList();
  }

  // The folds to ask their owner to open: all over the ends of new selections, and those that closed since over ones that wait already.
  public openedSince(before: FoldedView | null): readonly CodeFold[] {
    return before?.selections === this.selections ? this.over.filter(t => !before.over.some(u => u.startLine === t.startLine && u.lineCount === t.lineCount)) : this.over;
  }

  public holds(fold: CodeFold): boolean {
    return this.folds.any(t => t.startLine === fold.startLine && t.lineCount === fold.lineCount && t.collapsed === fold.collapsed);
  }

  // This view's rows are of an earlier text once the selections changed, so only their lines are looked up in them then.
  private awaits(selection: TextSelection, selections: IReadOnlyList<TextSelection>): boolean {
    return selections === this.selections ? this.misplaced.has(selection)
      : !Object.isNull(this.rows) && (this.rows.hides(selection.anchor.line) || this.rows.hides(selection.head.line));
  }

  private static endsIn(fold: CodeFold, selection: TextSelection): boolean {
    return [selection.anchor, selection.head].some(t => fold.startLine <= t.line && t.line < fold.startLine + fold.lineCount);
  }
}
