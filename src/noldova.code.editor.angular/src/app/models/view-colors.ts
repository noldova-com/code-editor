/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ILineTokenizer, TextDocument, TokenCache } from "@noldova/code.editor";

export class ViewColors {
  public readonly document: TextDocument;
  public readonly tokenizer: ILineTokenizer;
  public readonly cache: TokenCache;

  public constructor(document: TextDocument, tokenizer: ILineTokenizer, cache: TokenCache) {
    this.document = document;
    this.tokenizer = tokenizer;
    this.cache = cache;
  }
}
