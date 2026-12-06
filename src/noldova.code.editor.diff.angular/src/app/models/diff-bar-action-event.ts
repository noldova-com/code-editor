/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CodeBarAction } from "@noldova/code.editor.angular";
import type { LineChange } from "@noldova/code.editor.diff";

import type { DiffBar } from "./diff-bar.ts";

export class DiffBarActionEvent {
  public readonly change: LineChange;
  public readonly bar: DiffBar;
  public readonly action: CodeBarAction;

  public constructor(change: LineChange, bar: DiffBar, action: CodeBarAction) {
    this.change = change;
    this.bar = bar;
    this.action = action;
  }
}
