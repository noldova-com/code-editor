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
  public readonly forward: boolean;

  public constructor(from: TextSelection, position: TextPosition, forward: boolean) {
    this.from = from;
    this.position = position;
    this.forward = forward;
  }

  public foundIn(results: SearchResults): TextRange | null {
    return this.forward ? results.nextFound(this.position) : results.previousFound(this.position);
  }
}
