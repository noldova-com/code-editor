/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ILineTokenizer, type ITokenizerState, type LineToken, LineTokens } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";

import { ChainState } from "./chain-state.fixture.ts";

// Gives no tokens and records the longest run of lines tokenized in order from the top, which is how far the background pass has reached.
export class ChainTokenizer implements ILineTokenizer {
  public readonly initialState: ITokenizerState = new ChainState(0);
  public reached: number = 0;
  private readonly waits: Map<number, () => void> = new Map<number, () => void>();

  public tokenizeLine(_: string, state: ITokenizerState): LineTokens {
    const lines: number = (state instanceof ChainState ? state.lines : 0) + 1;
    this.reached = Math.max(this.reached, lines);
    for (const [target, resolve] of this.waits)
      if (this.reached >= target) {
        this.waits.delete(target);
        resolve();
      }

    return new LineTokens(new List<LineToken>(), new ChainState(lines));
  }

  public reachedAsync(lines: number): Promise<void> {
    if (this.reached >= lines)
      return Promise.resolve();
    const done: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    this.waits.set(lines, done.resolve);

    return done.promise;
  }
}
