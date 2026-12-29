/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CodeBlock } from "../folding/code-block.ts";

export class LayoutRow {
  public readonly line: number;
  public readonly block: CodeBlock | null;
  public readonly index: number;
  public readonly piece: number;
  // Whether it is the row below the line's own that holds the mark and the closing line of the fold the line heads.
  public readonly isLowered: boolean;

  public constructor(line: number, block: CodeBlock | null, index: number, piece: number = 0, isLowered: boolean = false) {
    this.line = line;
    this.block = block;
    this.index = index;
    this.piece = piece;
    this.isLowered = isLowered;
  }
}
