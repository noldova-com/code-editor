/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert } from "@noldova/context.testing";

import { EditorRegistries, type ILineTokenizer, Required } from "@noldova/code.editor";
import { TextMateContribution, TextMateLanguages } from "@noldova/code.editor.textmate";

export class TextMateFixture {
  public static registries(): EditorRegistries {
    const registries = new EditorRegistries();
    registries.add(new TextMateContribution());

    return registries;
  }

  public static async loadsLanguagesAsync(part: number, parts: number): Promise<void> {
    const registries = TextMateFixture.registries();
    const definitions = TextMateLanguages.definitions.toArray();
    const size = Math.ceil(definitions.length / parts);

    for (const language of definitions.slice(part * size, (part + 1) * size)) {
      const tokenizer = await TextMateFixture.tokenizerAsync(registries, language.id);
      Assert.areEqual(false, tokenizer.tokenizeLine("x", tokenizer.initialState).endState.equals(tokenizer.initialState), language.id);
    }
  }

  public static async tokenizerAsync(registries: EditorRegistries, name: string): Promise<ILineTokenizer> {
    const tokenizer: ILineTokenizer | null = await registries.highlighters.tokenizerAsync(Required.value(registries.languages.named(name)));
    Assert.isNotNull(tokenizer);

    return tokenizer;
  }
}
