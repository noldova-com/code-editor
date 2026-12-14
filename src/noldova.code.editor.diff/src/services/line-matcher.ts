/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { DiffSpan } from "@noldova/code.editor";
import { type IReadOnlyList, List } from "@noldova/context.collections";
import { type LineMatch, LineMatcher as AlikeLines } from "@noldova/diff";

import type { LineDiffInput } from "../models/line-diff-input.js";

export class LineMatcher {
  public static *steps(input: LineDiffInput, changes: IReadOnlyList<DiffSpan>): Generator<void, IReadOnlyList<DiffSpan>, void> {
    const matched: List<DiffSpan> = new List<DiffSpan>();
    for (const change of changes) {
      if ((change.originalEnd - change.originalStart) * (change.modifiedEnd - change.modifiedStart) <= 1) {
        matched.add(change);
        continue;
      }
      const pairs: readonly LineMatch[] | null = yield* AlikeLines.steps(input.original.slice(change.originalStart, change.originalEnd),
        input.modified.slice(change.modifiedStart, change.modifiedEnd));
      matched.addRange(LineMatcher.split(change, pairs ?? []));
    }

    return matched;
  }

  // The change split before each of its pairs, or whole when it has none or was too large to compare.
  private static split(change: DiffSpan, pairs: readonly LineMatch[]): IReadOnlyList<DiffSpan> {
    const sections: List<DiffSpan> = new List<DiffSpan>();
    let originalStart: number = change.originalStart;
    let modifiedStart: number = change.modifiedStart;
    for (const pair of pairs) {
      const original: number = change.originalStart + pair.original;
      const modified: number = change.modifiedStart + pair.modified;
      if (original > originalStart || modified > modifiedStart)
        sections.add(new DiffSpan(originalStart, original, modifiedStart, modified));
      originalStart = original;
      modifiedStart = modified;
    }
    sections.add(new DiffSpan(originalStart, change.originalEnd, modifiedStart, change.modifiedEnd));

    return sections;
  }
}
