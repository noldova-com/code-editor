/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LineChange } from "@noldova/code.editor.diff";

import type { DiffBar } from "./diff-bar.ts";
import { PlacedBar } from "./placed-bar.ts";

export class ChangeBar {
  public readonly id: string;
  public readonly change: LineChange;
  public readonly bar: DiffBar;

  public constructor(id: string, change: LineChange, bar: DiffBar) {
    this.id = id;
    this.change = change;
    this.bar = bar;
  }

  public placedAt(line: number): PlacedBar {
    return new PlacedBar(this.id, line, this.change, this.bar);
  }
}
