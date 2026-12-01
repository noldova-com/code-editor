/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EditorRegistries, type ILineTokenizer, Required } from "@noldova/code.editor";
import { TextMateContribution, TextMateTokenizer } from "@noldova/code.editor.textmate";

export class TextMateFixture {
  public static registries(): EditorRegistries {
    const registries = new EditorRegistries();
    registries.add(new TextMateContribution());

    return registries;
  }

  // The language's tokenizer once its warm-up has ended, so a test leaves no background work behind.
  public static async tokenizerAsync(registries: EditorRegistries, name: string): Promise<TextMateTokenizer> {
    const tokenizer: TextMateTokenizer = await TextMateFixture.textMateAsync(registries, name);
    await tokenizer.warmed;

    return tokenizer;
  }

  // The language's tokenizer while its warm-up may still run; a test disposes it, which ends the warm-up.
  public static async textMateAsync(registries: EditorRegistries, name: string): Promise<TextMateTokenizer> {
    return TextMateFixture.textMate(await registries.highlighters.tokenizerAsync(Required.value(registries.languages.named(name))));
  }

  public static textMate(tokenizer: ILineTokenizer | null): TextMateTokenizer {
    if (tokenizer instanceof TextMateTokenizer)
      return tokenizer;

    throw new Error("The highlighter did not make a TextMate tokenizer.");
  }
}
