/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TextPosition, TextSelection } from "@noldova/code.editor";
import type { IReadOnlyList } from "@noldova/context.collections";

import type { CodeFold } from "./code-fold.ts";

// A place an action leads to that a fold's change has yet to bring into view, for as long as the action's selections stay.
export class AwaitedReveal {
  public readonly selections: IReadOnlyList<TextSelection>;
  public readonly position: TextPosition;
  // The fold a key asked to open or close, until it has.
  public readonly fold: CodeFold | null;

  public constructor(selections: IReadOnlyList<TextSelection>, position: TextPosition, fold: CodeFold | null = null) {
    this.selections = selections;
    this.position = position;
    this.fold = fold;
  }
}
