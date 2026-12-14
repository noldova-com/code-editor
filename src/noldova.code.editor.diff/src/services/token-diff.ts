/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type DiffSpan, type IDiffAlgorithm, TextRange } from "@noldova/code.editor";
import { type IReadOnlyList, List } from "@noldova/context.collections";

import { ChangeRanges } from "../models/change-ranges.js";
import type { LineChange } from "../models/line-change.js";
import { LineToken } from "../models/line-token.js";
import { Resources } from "../resources.js";

export class TokenDiff {
  public static rangesOf(algorithm: IDiffAlgorithm, change: LineChange, original: IReadOnlyList<string>, modified: IReadOnlyList<string>): ChangeRanges {
    const before: readonly LineToken[] = TokenDiff.tokensOf(original);
    const after: readonly LineToken[] = TokenDiff.tokensOf(modified);
    const spans: IReadOnlyList<DiffSpan> = algorithm.lines(new List<string>(before.map(t => t.text)), new List<string>(after.map(t => t.text)));

    return new ChangeRanges(
      TokenDiff.rangesIn(original, change.originalStart, before, new Set<LineToken>(spans.selectMany(t => before.slice(t.originalStart, t.originalEnd)))),
      TokenDiff.rangesIn(modified, change.modifiedStart, after, new Set<LineToken>(spans.selectMany(t => after.slice(t.modifiedStart, t.modifiedEnd)))));
  }

  private static tokensOf(lines: IReadOnlyList<string>): readonly LineToken[] {
    return lines.selectMany((text, line) => [...text.matchAll(Resources.tokenPattern)].flatMap(t => TokenDiff.split(t[0], line, t.index))).toArray();
  }

  private static split(run: string, line: number, start: number): readonly LineToken[] {
    if (Resources.wordStartPattern.test(run))
      return Resources.unspacedPattern.test(run) ? TokenDiff.segmentsOf(Resources.wordSegmenter, run, line, start) : [new LineToken(run, line, start)];

    return Resources.plainPattern.test(run) ? [...run].map((t, index) => new LineToken(t, line, start + index))
      : TokenDiff.segmentsOf(Resources.signSegmenter, run, line, start);
  }

  private static segmentsOf(segmenter: Intl.Segmenter, run: string, line: number, start: number): readonly LineToken[] {
    return [...segmenter.segment(run)].map(t => new LineToken(t.segment, line, start + t.index));
  }

  private static rangesIn(lines: IReadOnlyList<string>, firstLine: number, tokens: readonly LineToken[], changed: ReadonlySet<LineToken>): IReadOnlyList<TextRange> {
    const ranges: List<TextRange> = new List<TextRange>();
    for (const line of new List<LineToken>(tokens).groupBy(t => t.line)) {
      const marked: IReadOnlyList<LineToken> = line.where(t => changed.has(t)).toList();
      if (marked.any() && marked.count() * 2 <= line.count())
        ranges.addRange(TokenDiff.joined(marked, lines.get(line.key), firstLine + line.key));
    }

    return ranges;
  }

  private static joined(tokens: IReadOnlyList<LineToken>, text: string, line: number): IReadOnlyList<TextRange> {
    const ranges: List<TextRange> = new List<TextRange>();
    let start: number = tokens.first().start;
    let end: number = start;
    for (const token of tokens) {
      if (!TokenDiff.isJoining(text.slice(end, token.start))) {
        ranges.add(TextRange.of(line, start, line, end));
        start = token.start;
      }
      end = token.end;
    }
    ranges.add(TextRange.of(line, start, line, end));

    return ranges;
  }

  private static isJoining(gap: string): boolean {
    return Resources.joiningGapPattern.test(gap) || Resources.signsPattern.test(gap) && [...Resources.signSegmenter.segment(gap)].length === 1;
  }
}
