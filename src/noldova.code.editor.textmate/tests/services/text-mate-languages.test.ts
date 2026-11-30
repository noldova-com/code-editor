/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Assert, TestClass, TestMethod, Timeout } from "@noldova/context.testing";

import { TextMateLanguages } from "@noldova/code.editor.textmate";

import { TextMateFixture } from "../fixtures/text-mate.fixture.js";

@TestClass
export class TextMateLanguagesTests {
  @TestMethod
  @Timeout(60_000)
  public async loadsEveryDefaultLanguagesGrammarOnlyWhenAskedAndTokenizesALineWithIt(): Promise<void> {
    const registries = TextMateFixture.registries();

    for (const language of TextMateLanguages.definitions) {
      const tokenizer = await TextMateFixture.tokenizerAsync(registries, language.id);
      Assert.areEqual(false, tokenizer.tokenizeLine("x", tokenizer.initialState).endState.equals(tokenizer.initialState), language.id);
    }
  }
}
