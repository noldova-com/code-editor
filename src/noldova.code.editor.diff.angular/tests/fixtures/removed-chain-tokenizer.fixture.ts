/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ILineTokenizer, type ITokenizerState, type LineToken, LineTokens } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";

import { RemovedChainState } from "./removed-chain-state.fixture.ts";

// Gives no tokens and records the longest run of lines tokenized in order from the top through a line starting with the removed prefix, which only the
// original text holds: how far the background pass over the original has reached.
export class RemovedChainTokenizer implements ILineTokenizer {
  public static readonly PREFIX: string = "removed ";

  public readonly initialState: ITokenizerState = new RemovedChainState(0, false);
  public reached: number = 0;
  private readonly waits: Map<number, () => void> = new Map<number, () => void>();

  public tokenizeLine(text: string, state: ITokenizerState): LineTokens {
    const before: RemovedChainState = state instanceof RemovedChainState ? state : new RemovedChainState(0, false);
    const next: RemovedChainState = new RemovedChainState(before.lines + 1, before.removed || text.startsWith(RemovedChainTokenizer.PREFIX));
    if (next.removed)
      this.reach(next.lines);

    return new LineTokens(new List<LineToken>(), next);
  }

  public reachedAsync(lines: number): Promise<void> {
    if (this.reached >= lines)
      return Promise.resolve();
    const done: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    this.waits.set(lines, done.resolve);

    return done.promise;
  }

  private reach(lines: number): void {
    this.reached = Math.max(this.reached, lines);
    for (const [target, resolve] of this.waits)
      if (this.reached >= target) {
        this.waits.delete(target);
        resolve();
      }
  }
}
