/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TextDocument, TextSelection } from "@noldova/code.editor";
import type { IReadOnlyList } from "@noldova/context.collections";

import type { CodeFold } from "./code-fold.ts";
import type { FoldedRows } from "./folded-rows.ts";

// What a view showed when it last looked whether its folds hide a caret.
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
}
