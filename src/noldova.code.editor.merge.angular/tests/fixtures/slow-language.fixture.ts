/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BuiltInTokenTypes, type EditorRegistries, type IHighlighter, type ILanguageDefinition, type ILineTokenizer, type ITokenizerState, LanguageDefinition, LineToken,
  LineTokens } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";

// Makes each line one keyword, calling back before it reads the line.
export class SlowLanguage implements IHighlighter, ILineTokenizer, ITokenizerState {
  public readonly id: string = "slow-highlighter";
  public readonly language: ILanguageDefinition = new LanguageDefinition("slow-language");
  public readonly initialState: ITokenizerState = this;
  private readonly onLine: () => void;

  public constructor(registries: EditorRegistries, onLine: () => void) {
    this.onLine = onLine;
    registries.languages.register(this.language);
    registries.highlighters.register(this);
  }

  public supports(language: ILanguageDefinition): boolean {
    return language === this.language;
  }

  public createAsync(): Promise<ILineTokenizer> {
    return Promise.resolve(this);
  }

  public tokenizeLine(text: string, state: ITokenizerState): LineTokens {
    this.onLine();

    return new LineTokens(new List<LineToken>([new LineToken(0, text.length, BuiltInTokenTypes.keyword.id)]), state);
  }

  public equals(other: ITokenizerState): boolean {
    return other === this;
  }
}
