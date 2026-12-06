/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LineChange } from "@noldova/code.editor.diff";
import { type IReadOnlyList, List } from "@noldova/context.collections";

import type { IDiffBars } from "../../src/app/interfaces/i-diff-bars.ts";
import type { DiffBar } from "../../src/app/models/diff-bar.ts";

export class ChangeBars implements IDiffBars {
  private readonly bars: readonly (readonly DiffBar[])[];

  public constructor(...bars: readonly (readonly DiffBar[])[]) {
    this.bars = bars;
  }

  public barsOf(change: LineChange): IReadOnlyList<DiffBar> {
    return new List<DiffBar>(this.bars[change.index] ?? []);
  }
}
