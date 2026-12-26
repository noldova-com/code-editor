/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ConflictChoice } from "../enums/conflict-choice.js";

export class ConflictPlace {
  public readonly start: number;
  public readonly end: number;
  public readonly choice: ConflictChoice | null;
  public readonly isSuggestionChosen: boolean;

  public constructor(start: number, end: number, choice: ConflictChoice | null, isSuggestionChosen: boolean) {
    this.start = start;
    this.end = end;
    this.choice = choice;
    this.isSuggestionChosen = isSuggestionChosen;
  }
}
