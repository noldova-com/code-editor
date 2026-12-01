/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITokenizerState } from "@noldova/code.editor";

// The state after a run of lines tokenized in order from the initial state: how many lines the run holds.
export class ChainState implements ITokenizerState {
  public readonly lines: number;

  public constructor(lines: number) {
    this.lines = lines;
  }

  public equals(other: ITokenizerState): boolean {
    return other instanceof ChainState && other.lines === this.lines;
  }
}
