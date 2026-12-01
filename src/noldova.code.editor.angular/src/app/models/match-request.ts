/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SearchResults, TextPosition, TextRange, TextSelection } from "@noldova/code.editor";

export class MatchRequest {
  public readonly from: TextSelection;
  public readonly position: TextPosition;
  public readonly isForward: boolean;

  public constructor(from: TextSelection, position: TextPosition, isForward: boolean) {
    this.from = from;
    this.position = position;
    this.isForward = isForward;
  }

  public foundIn(results: SearchResults): TextRange | null {
    return this.isForward ? results.nextFound(this.position) : results.previousFound(this.position);
  }
}
