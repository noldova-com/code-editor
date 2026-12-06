/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DiffSide } from "@noldova/code.editor.diff";

export class DiffCaret {
  public readonly side: DiffSide;
  public readonly line: number;

  public constructor(side: DiffSide, line: number) {
    this.side = side;
    this.line = line;
  }
}
