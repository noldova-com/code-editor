/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LineChange } from "@noldova/code.editor.diff";
import type { IReadOnlyList } from "@noldova/context.collections";

import type { DiffAction } from "../models/diff-action.ts";

export interface IDiffActions {
  actionsOf(change: LineChange): IReadOnlyList<DiffAction>;
}
