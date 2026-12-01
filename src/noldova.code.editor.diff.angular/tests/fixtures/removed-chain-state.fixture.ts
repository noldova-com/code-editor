/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITokenizerState } from "@noldova/code.editor";

// The state after a run of lines tokenized in order from the initial state: how many lines the run holds, and whether a removed line was among them.
export class RemovedChainState implements ITokenizerState {
  public readonly lines: number;
  public readonly removed: boolean;

  public constructor(lines: number, removed: boolean) {
    this.lines = lines;
    this.removed = removed;
  }

  public equals(other: ITokenizerState): boolean {
    return other instanceof RemovedChainState && other.lines === this.lines && other.removed === this.removed;
  }
}
