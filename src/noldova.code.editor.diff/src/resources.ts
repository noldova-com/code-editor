/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class Resources {
  public static readonly empty: string = "";
  public static readonly lineFeed: string = "\n";
  public static readonly defaultAlgorithmId: string = "noldova.diff";
  public static readonly diffContribution: string = "noldova.code.editor.diff";
  public static readonly lineDiffJobPrefix: string = "code.editor.diff.lines:";
  public static readonly tokenPattern: RegExp = /[\p{L}\p{M}\p{N}_$]+|\S/gu;
  public static readonly joiningGapPattern: RegExp = /^[^\p{L}\p{M}\p{N}_$]?$/u;
  public static readonly wordPattern: RegExp = /[\p{L}\p{M}\p{N}_$]+/gu;
  public static readonly whitespacePattern: RegExp = /\s+/gu;
  public static readonly chanceMatchLength: number = 4;
  public static readonly chanceMatchLines: number = 5;
  public static readonly chanceMatchChangedLines: number = 6;
  public static readonly matchedCellLimit: number = 40000;
  public static readonly leastLikeness: number = 0.5;
  public static readonly encodeSliceLength: number = 4096;
  public static readonly defaultContextLines: number = 3;
  public static readonly defaultMinimumHiddenLines: number = 3;
  public static readonly defaultCharacterDiffLimit: number = 20000;
  public static readonly lineChangeWidth: number = 4;
  public static readonly originalStartOffset: number = 0;
  public static readonly originalEndOffset: number = 1;
  public static readonly modifiedStartOffset: number = 2;
  public static readonly modifiedEndOffset: number = 3;
  public static readonly missingSideNotEmptyExceptionName: string = "MissingSideNotEmptyException";
  public static readonly missingSidePrefix: string = "The missing ";
  public static readonly missingSideSuffix: string = " side of a diff must be the empty text.";

  public static formatMissingSideNotEmpty(side: string): string {
    return `${Resources.missingSidePrefix}${side}${Resources.missingSideSuffix}`;
  }

  public static formatLineDiffJob(algorithmId: string): string {
    return `${Resources.lineDiffJobPrefix}${algorithmId}`;
  }
}
