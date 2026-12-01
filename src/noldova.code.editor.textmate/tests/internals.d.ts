/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

declare module "@noldova/code.editor.textmate/services/pattern-cache.js" {
  export class PatternCache extends Map<string, RegExp | Error> {
    public constructor(limit: number);
    public override get(pattern: string): RegExp | Error | undefined;
    public override set(pattern: string, compiled: RegExp | Error): this;
  }
}

declare module "@noldova/code.editor.textmate/services/pattern-warmup.js" {
  import type { IBackgroundJob } from "@noldova/code.editor";
  import type { LanguageRegistration, RegexEngine } from "@shikijs/primitive/types";

  export class PatternWarmup implements IBackgroundJob<number, void> {
    public readonly name: string;
    public readonly rootCount: number;
    public constructor(engine: RegexEngine, languages: readonly LanguageRegistration[], grammar: string);
    public get count(): number;
    public warmAsync(until: number): Promise<void>;
    public warmRestAsync(): Promise<void>;
    public steps(until: number): Generator<void, void, void>;
    public stop(): void;
  }
}
