/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { CodeFold } from "./code-fold.ts";
import type { InsertedRows } from "../rows/inserted-rows.ts";

export class CodeBlock {
  public readonly line: number;
  public readonly length: number;
  public readonly hidden: number;
  public readonly rows: InsertedRows | null;
  public readonly fold: CodeFold | null;

  public constructor(line: number, length: number, hidden: number, rows: InsertedRows | null, fold: CodeFold | null) {
    this.line = line;
    this.length = length;
    this.hidden = hidden;
    this.rows = rows;
    this.fold = fold;
  }

  // Whether it is the row for a headed fold's mark and closing line, which stands right below the rows of the line that heads the fold.
  public get isLowered(): boolean {
    return this.length > 0 && this.fold?.headed === true;
  }

  public get isLine(): boolean {
    return Object.isNull(this.rows) && Object.isNull(this.fold);
  }
}
