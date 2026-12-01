/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";
import type { PatternScanner, RegexEngine, RegexEngineString } from "@shikijs/primitive/types";

// The JavaScript engine, refusing patterns it cannot convert, recording each pattern a scanner is asked for and each search a scanner runs.
export class RecordingEngine implements RegexEngine {
  public readonly scanned: string[] = [];
  public readonly searched: string[] = [];
  private readonly engine: RegexEngine = createJavaScriptRegexEngine();

  public createScanner(patterns: (string | RegExp)[]): PatternScanner {
    this.scanned.push(...patterns.map(t => String(t)));
    const scanner: PatternScanner = this.engine.createScanner(patterns);

    return {
      findNextMatchSync: (text, start, options) => {
        this.searched.push(...patterns.map(t => String(t)));

        return scanner.findNextMatchSync(text, start, options);
      }
    };
  }

  public createString(text: string): RegexEngineString {
    return this.engine.createString(text);
  }
}
