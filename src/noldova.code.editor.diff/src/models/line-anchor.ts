/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DiffSide } from "../enums/diff-side.js";

export class LineAnchor {
  public readonly original: number;
  public readonly modified: number;

  public constructor(original: number, modified: number) {
    this.original = original;
    this.modified = modified;
  }

  public on(side: DiffSide): number {
    return side === DiffSide.Original ? this.original : this.modified;
  }

  public movedBy(lines: number, side: DiffSide): LineAnchor {
    return side === DiffSide.Original ? new LineAnchor(this.original + lines, this.modified) : new LineAnchor(this.original, this.modified + lines);
  }
}
