/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

declare module "@noldova/code.editor/models/text/line-replacement.js" {
  import type { LineChunk } from "@noldova/code.editor/models/text/line-chunk.js";

  export class LineReplacement {
    public readonly start: number;
    public readonly deleteCount: number;
    public readonly lines: readonly LineChunk[];
  }
}

declare module "@noldova/code.editor/models/text/line-chunk.js" {
  import type { LineReplacement } from "@noldova/code.editor/models/text/line-replacement.js";

  export class LineChunk {
    public readonly length: number;
    private constructor();
    public static ofLines(texts: readonly string[], endings: readonly string[]): LineChunk;
    public static ofSource(source: string, lineCount: number): LineChunk;
    public get lineCount(): number;
    public get texts(): readonly string[];
    public get endings(): readonly string[];
    public textAt(line: number): string;
    public endingAt(line: number): string;
    public text(): string;
    public linesText(from: number, to: number): string;
    public replace(replacements: readonly LineReplacement[]): readonly LineChunk[];
    public offsetOf(line: number): number;
    public lineAt(offset: number): number;
    public index(source: string): void;
  }
}

declare module "@noldova/code.editor/models/text/line-breaks.js" {
  export class LineBreaks {
    public readonly count: number;
    public readonly tailLength: number;
    private constructor();
    public static of(text: string): LineBreaks;
  }
}

declare module "@noldova/code.editor/models/tokens/stale-state.js" {
  import type { ITokenizerState } from "@noldova/code.editor";

  export class StaleState implements ITokenizerState {
    public equals(other: ITokenizerState): boolean;
  }
}

declare module "@noldova/code.editor/services/text-search.js" {
  import type { TextDocument, TextRange, TextSearch as PublicTextSearch } from "@noldova/code.editor";

  export class TextSearch extends PublicTextSearch {
    public get searchedCharacters(): number;
    public columnsIn(document: TextDocument, line: number): readonly number[];
    public columnsWithin(document: TextDocument, line: number, ranges: Iterable<TextRange>): readonly number[];
  }
}

declare module "@noldova/code.editor/services/platforms.js" {
  export class Platforms {
    public static of(platform: string): string;
  }
}

declare module "@noldova/code.editor/resources.js" {
  export class Resources {
    public static readonly diffAlgorithmRegistry: string;
    public static readonly backgroundJobRegistry: string;
    public static readonly message: "message";
  }
}
