/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TestClass, TestMethod, Timeout } from "@noldova/context.testing";

import { TextMateFixture } from "../fixtures/text-mate.fixture.js";

@TestClass
export class TextMateLanguagesSecondThirdTests {
  @TestMethod
  @Timeout(60_000)
  public async loadsTheGrammarOfEachLanguageInTheDefaultsSecondThirdOnlyWhenAskedAndTokenizesALineWithIt(): Promise<void> {
    await TextMateFixture.loadsLanguagesAsync(1, 3);
  }
}
