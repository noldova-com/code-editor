/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { TextDocument, TextPosition, TextSelection } from "@noldova/code.editor";
import type { IReadOnlyList } from "@noldova/context.collections";

import type { CodeFold } from "./code-fold.ts";
import type { FoldedRows } from "./folded-rows.ts";

// What a view shows of its folds and selections at one time.
export class FoldedView {
  public readonly document: TextDocument;
  public readonly folds: IReadOnlyList<CodeFold>;
  public readonly rows: FoldedRows | null;
  public readonly selections: IReadOnlyList<TextSelection>;

  public constructor(document: TextDocument, folds: IReadOnlyList<CodeFold>, rows: FoldedRows | null, selections: IReadOnlyList<TextSelection>) {
    this.document = document;
    this.folds = folds;
    this.rows = rows;
    this.selections = selections;
  }

  // The selections, shortened to what stays in view where a fold closed over an end that was in view before.
  public keptSince(before: FoldedView | null): IReadOnlyList<TextSelection> {
    const rows: FoldedRows | null = this.rows;
    if (Object.isNull(rows) || before?.folds === this.folds)
      return this.selections;
    const closes = (from: TextPosition, to: TextPosition): boolean => from.equals(to) || before?.rows?.hides(from.line) !== true;

    return this.selections.select(t => {
      const shown: TextSelection = rows.shownOf(t);

      return closes(t.anchor, shown.anchor) && closes(t.head, shown.head) ? shown : t;
    }).toList();
  }

  // The closed folds that hide a place where one of these selections ends, but for a selection that holds all the hidden lines.
  public foldsOver(selections: IReadOnlyList<TextSelection>): readonly CodeFold[] {
    const rows: FoldedRows | null = this.rows;
    if (Object.isNull(rows))
      return [];
    const hidden: TextPosition[] = [];
    for (const selection of selections) {
      const shown: TextSelection = rows.shownOf(selection);
      if (!shown.anchor.equals(selection.anchor))
        hidden.push(selection.anchor);
      if (!shown.head.equals(selection.head))
        hidden.push(selection.head);
    }

    return hidden.length === 0 ? [] : this.folds.where(t => t.headed && t.collapsed && hidden.some(u => t.startLine <= u.line && u.line < t.startLine + t.lineCount)).toArray();
  }
}
