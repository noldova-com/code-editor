/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { BinarySearchService, type IReadOnlyList, List } from "@noldova/context.collections";

import type { AppliedEdit } from "../models/editing/applied-edit.js";
import type { TextChange } from "../models/text/text-change.js";
import type { TextDocument } from "../models/text/text-document.js";
import { TextPosition } from "../models/text/text-position.js";
import { TextRange } from "../models/text/text-range.js";

export class SearchScope implements Disposable {
  private readonly stop: () => void;
  private parts: IReadOnlyList<TextRange>;

  public constructor(document: TextDocument, ranges: IReadOnlyList<TextRange>) {
    this.parts = SearchScope.joined(ranges.where(t => !t.isEmpty).select(t => SearchScope.wholeLines(document, t)).orderBy(t => t.start, (a, b) => a.compareTo(b)));
    this.stop = document.onChange(t => this.follow(t));
  }

  public get ranges(): IReadOnlyList<TextRange> {
    return this.parts;
  }

  public rangesOn(line: number): IReadOnlyList<TextRange> {
    const ranges: List<TextRange> = new List<TextRange>();
    for (let at: number = BinarySearchService.lowerBoundBy(this.parts, line, t => t.end.line); at < this.parts.count() && this.parts.get(at).start.line <= line; at++)
      ranges.add(this.parts.get(at));

    return ranges;
  }

  public [Symbol.dispose](): void {
    this.stop();
  }

  private follow(change: TextChange): void {
    this.parts = SearchScope.joined(this.parts.select(t => new TextRange(SearchScope.startAfter(change, t.start), change.map(t.end))));
  }

  // A position an edit starts at or reaches stays before the new text, so that what replaces a scope's beginning is still in it.
  // Several edits can start there, as when an undo puts back texts that stood side by side: it stays before the first one's.
  private static startAfter(change: TextChange, start: TextPosition): TextPosition {
    const at: number = BinarySearchService.lowerBoundBy(change.edits, start, t => t.oldRange.start, (a, b) => a.compareTo(b));
    const here: AppliedEdit | undefined = change.edits.tryGet(at);
    if (!Object.isUndefined(here) && here.oldRange.start.equals(start))
      return here.newRange.start;
    const before: AppliedEdit | undefined = change.edits.tryGet(at - 1);

    return Object.isUndefined(before) || start.compareTo(before.oldRange.end) > 0 ? change.map(start) : before.newRange.start;
  }

  // A selection that ends before a line's first character doesn't reach that line.
  private static wholeLines(document: TextDocument, range: TextRange): TextRange {
    const first: number = range.start.line;
    if (range.end.line === first)
      return range;
    const last: number = range.end.column === 0 ? range.end.line - 1 : range.end.line;

    return new TextRange(new TextPosition(first, 0), new TextPosition(last, document.lineText(last).length));
  }

  private static joined(sorted: Iterable<TextRange>): IReadOnlyList<TextRange> {
    const parts: TextRange[] = [];
    for (const range of sorted) {
      const last: TextRange | undefined = parts.at(-1);
      if (Object.isUndefined(last) || range.start.compareTo(last.end) > 0)
        parts.push(range);
      else if (range.end.compareTo(last.end) > 0)
        parts[parts.length - 1] = new TextRange(last.start, range.end);
    }

    return new List<TextRange>(parts);
  }
}
