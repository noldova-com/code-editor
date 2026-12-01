/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert } from "@noldova/context.testing";

import { EditorRegistries, type ILineTokenizer, Required } from "@noldova/code.editor";
import { TextMateContribution } from "@noldova/code.editor.textmate";

export class TextMateFixture {
  public static registries(): EditorRegistries {
    const registries = new EditorRegistries();
    registries.add(new TextMateContribution());

    return registries;
  }

  public static async tokenizerAsync(registries: EditorRegistries, name: string): Promise<ILineTokenizer> {
    const tokenizer: ILineTokenizer | null = await registries.highlighters.tokenizerAsync(Required.value(registries.languages.named(name)));
    Assert.isNotNull(tokenizer);

    return tokenizer;
  }
}
