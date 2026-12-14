/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { DiffSpan, Required } from "@noldova/code.editor";
import { Enumerable, type IReadOnlyList, List } from "@noldova/context.collections";

import type { LineDiffInput } from "../models/line-diff-input.js";
import { Resources } from "../resources.js";

export class LineMatcher {
  public static *steps(input: LineDiffInput, changes: IReadOnlyList<DiffSpan>): Generator<void, IReadOnlyList<DiffSpan>, void> {
    const matched: List<DiffSpan> = new List<DiffSpan>();
    for (const change of LineMatcher.withoutChanceMatches(input.original, changes)) {
      const rows: number = change.originalEnd - change.originalStart;
      const columns: number = change.modifiedEnd - change.modifiedStart;
      if (rows * columns <= 1 || rows * columns > Resources.matchedCellLimit)
        matched.add(change);
      else
        matched.addRange(yield* LineMatcher.sections(input, change, rows, columns));
    }

    return matched;
  }

  private static withoutChanceMatches(original: readonly string[], changes: IReadOnlyList<DiffSpan>): IReadOnlyList<DiffSpan> {
    let joined: List<DiffSpan> = new List<DiffSpan>(changes);
    let count: number;
    do {
      count = joined.count();
      joined = joined.aggregate(new List<DiffSpan>(), (total, change) => {
        const last: DiffSpan | undefined = total.lastOrDefault();
        if (Object.isUndefined(last) || !LineMatcher.isChance(original, last, change))
          total.add(change);
        else
          total.set(total.count() - 1, new DiffSpan(last.originalStart, change.originalEnd, last.modifiedStart, change.modifiedEnd));

        return total;
      });
    } while (joined.count() < count);

    return joined;
  }

  private static isChance(original: readonly string[], before: DiffSpan, after: DiffSpan): boolean {
    const sizes: readonly number[] = [before.originalEnd - before.originalStart, before.modifiedEnd - before.modifiedStart,
      after.originalEnd - after.originalStart, after.modifiedEnd - after.modifiedStart];
    if (sizes.includes(0) || sizes.reduce((a, b) => a + b) < Resources.chanceMatchChangedLines || after.originalStart - before.originalEnd > Resources.chanceMatchLines)
      return false;

    return original.slice(before.originalEnd, after.originalStart).join(Resources.empty).replace(Resources.whitespacePattern, Resources.empty).length
      <= Resources.chanceMatchLength;
  }

  private static *sections(input: LineDiffInput, change: DiffSpan, rows: number, columns: number): Generator<void, IReadOnlyList<DiffSpan>, void> {
    const original: readonly (readonly string[])[] = LineMatcher.wordsOf(input.original, change.originalStart, change.originalEnd);
    const modified: readonly (readonly string[])[] = LineMatcher.wordsOf(input.modified, change.modifiedStart, change.modifiedEnd);
    const width: number = columns + 1;
    const alike: number[] = new Array<number>(rows * width).fill(0);
    const best: number[] = new Array<number>((rows + 1) * width).fill(0);
    for (const row of Enumerable.range(0, rows).reverse()) {
      yield;
      for (const column of Enumerable.range(0, columns).reverse()) {
        const at: number = row * width + column;
        const likeness: number = LineMatcher.likeness(Required.at(original, row), Required.at(modified, column));
        alike[at] = likeness;
        best[at] = Math.max(Required.at(best, at + width), Required.at(best, at + 1), likeness > 0 ? likeness + Required.at(best, at + width + 1) : 0);
      }
    }

    return LineMatcher.split(change, alike, best, width);
  }

  private static split(change: DiffSpan, alike: readonly number[], best: readonly number[], width: number): IReadOnlyList<DiffSpan> {
    const sections: List<DiffSpan> = new List<DiffSpan>();
    let originalStart: number = change.originalStart;
    let modifiedStart: number = change.modifiedStart;
    let row: number = 0;
    let column: number = 0;
    while (Required.at(best, row * width + column) > 0) {
      const at: number = row * width + column;
      const likeness: number = Required.at(alike, at);
      if (likeness > 0 && Required.at(best, at) === likeness + Required.at(best, at + width + 1)) {
        const original: number = change.originalStart + row;
        const modified: number = change.modifiedStart + column;
        if (original > originalStart || modified > modifiedStart)
          sections.add(new DiffSpan(originalStart, original, modifiedStart, modified));
        originalStart = original;
        modifiedStart = modified;
        row++;
        column++;
      }
      else if (Required.at(best, at) === Required.at(best, at + width))
        row++;
      else
        column++;
    }
    sections.add(new DiffSpan(originalStart, change.originalEnd, modifiedStart, change.modifiedEnd));

    return sections;
  }

  private static wordsOf(lines: readonly string[], start: number, end: number): readonly (readonly string[])[] {
    return lines.slice(start, end).map(t => (t.match(Resources.wordPattern) ?? []).toSorted());
  }

  private static likeness(original: readonly string[], modified: readonly string[]): number {
    let shared: number = 0;
    let left: number = 0;
    let right: number = 0;
    while (left < original.length && right < modified.length) {
      const a: string = Required.at(original, left);
      const b: string = Required.at(modified, right);
      if (a === b)
        shared++;
      if (a <= b)
        left++;
      if (b <= a)
        right++;
    }
    const likeness: number = 2 * shared / Math.max(1, original.length + modified.length);

    return likeness > Resources.leastLikeness ? likeness : 0;
  }
}
