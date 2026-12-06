/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CodeBar } from "@noldova/code.editor.angular";
import type { LineChange } from "@noldova/code.editor.diff";

import type { DiffBar } from "./diff-bar.ts";

export class PlacedBar extends CodeBar {
  public readonly change: LineChange;
  public readonly diffBar: DiffBar;

  public constructor(id: string, line: number, change: LineChange, bar: DiffBar) {
    super(id, line, bar.note, bar.icon, bar.actions, bar.background, bar.color);
    this.change = change;
    this.diffBar = bar;
  }
}
