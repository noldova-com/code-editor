/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

declare module "@noldova/code.editor.textmate/interfaces/i-page-scheduler.js" {
  export interface IPageScheduler {
    readonly performance: Pick<Performance, "now">;
    readonly requestAnimationFrame?: ((callback: FrameRequestCallback) => number) | undefined;
    readonly cancelAnimationFrame?: ((request: number) => void) | undefined;
    readonly requestIdleCallback?: ((callback: IdleRequestCallback) => number) | undefined;
    readonly cancelIdleCallback?: ((request: number) => void) | undefined;
  }
}

declare module "@noldova/code.editor.textmate/services/pattern-cache.js" {
  export class PatternCache extends Map<string, RegExp | Error> {
    public constructor(limit: number);
    public override get(pattern: string): RegExp | Error | undefined;
    public override set(pattern: string, compiled: RegExp | Error): this;
  }
}

declare module "@noldova/code.editor.textmate/services/pattern-warmup.js" {
  import type { IBackgroundJob } from "@noldova/code.editor";
  import type { IPageScheduler } from "@noldova/code.editor.textmate/interfaces/i-page-scheduler.js";
  import type { LanguageRegistration, RegexEngine } from "@shikijs/primitive/types";

  export class PatternWarmup implements IBackgroundJob<number, void> {
    public readonly name: string;
    public readonly rootCount: number;
    public constructor(engine: RegexEngine, languages: readonly LanguageRegistration[], grammar: string, page?: IPageScheduler);
    public get count(): number;
    public warmAsync(until: number): Promise<void>;
    public warmRestAsync(): Promise<void>;
    public steps(until: number): Generator<void, void, void>;
    public stop(): void;
  }
}

declare module "@noldova/code.editor.textmate/services/text-mate-tokenizer.js" {
  import type { ILineTokenizer, ITokenizerState, LineTokens } from "@noldova/code.editor";
  import type { ScopeRule } from "@noldova/code.editor.textmate";
  import type { IPageScheduler } from "@noldova/code.editor.textmate/interfaces/i-page-scheduler.js";
  import type { IReadOnlyList } from "@noldova/context.collections";
  import type { LanguageInput, RegexEngine } from "@shikijs/primitive/types";

  export class TextMateTokenizer implements ILineTokenizer, Disposable {
    public readonly initialState: ITokenizerState;
    public static createAsync(grammar: string, load: LanguageInput, engine: RegexEngine, rules?: IReadOnlyList<ScopeRule>, lineLengthLimit?: number,
      page?: IPageScheduler): Promise<TextMateTokenizer>;
    public tokenizeLine(text: string, state: ITokenizerState): LineTokens;
    public [Symbol.dispose](): void;
  }
}
