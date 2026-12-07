/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { LineChange } from "@noldova/code.editor.diff";
import { Dictionary, type IReadOnlyList, List } from "@noldova/context.collections";

import type { IDiffActions } from "../../src/app/interfaces/i-diff-actions.ts";
import type { DiffAction } from "../../src/app/models/diff-action.ts";

export class ListedActions implements IDiffActions {
  public readonly asked: LineChange[] = [];
  private readonly actions: readonly DiffAction[];
  private readonly byIndex: Dictionary<number, readonly DiffAction[]> = new Dictionary<number, readonly DiffAction[]>();

  public constructor(actions: readonly DiffAction[]) {
    this.actions = actions;
  }

  public given(index: number, actions: readonly DiffAction[]): ListedActions {
    this.byIndex.set(index, actions);

    return this;
  }

  public actionsOf(change: LineChange): IReadOnlyList<DiffAction> {
    this.asked.push(change);

    return new List<DiffAction>(this.byIndex.tryGet(change.index) ?? this.actions);
  }
}
