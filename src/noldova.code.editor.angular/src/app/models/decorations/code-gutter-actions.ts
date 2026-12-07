/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IReadOnlyList } from "@noldova/context.collections";

import type { CodeGutterAction } from "./code-gutter-action.ts";

export class CodeGutterActions {
  public readonly actions: IReadOnlyList<CodeGutterAction>;
  public readonly shown: boolean;

  public constructor(actions: IReadOnlyList<CodeGutterAction>, shown: boolean = false) {
    this.actions = actions;
    this.shown = shown;
  }
}
