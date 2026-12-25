/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ILineTokenizer, ITokenizerState, LineTokens } from "@noldova/code.editor";

import { KeywordTokenizer } from "./keyword-tokenizer.fixture.ts";

// Calls back before each line it tokenizes.
export class WatchedTokenizer implements ILineTokenizer {
  private readonly inner: KeywordTokenizer = new KeywordTokenizer();
  public readonly initialState: ITokenizerState = this.inner.initialState;
  private readonly onLine: () => void;

  public constructor(onLine: () => void) {
    this.onLine = onLine;
  }

  public tokenizeLine(text: string, state: ITokenizerState): LineTokens {
    this.onLine();

    return this.inner.tokenizeLine(text, state);
  }
}
