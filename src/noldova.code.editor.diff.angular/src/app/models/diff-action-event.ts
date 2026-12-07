/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LineChange } from "@noldova/code.editor.diff";

import type { DiffAction } from "./diff-action.ts";

export class DiffActionEvent {
  public readonly change: LineChange;
  public readonly action: DiffAction;

  public constructor(change: LineChange, action: DiffAction) {
    this.change = change;
    this.action = action;
  }
}
