/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type IReadOnlyList, List } from "@noldova/context.collections";

import type { TextDocument } from "../models/text/text-document.js";
import type { TextPosition } from "../models/text/text-position.js";
import { TextRange } from "../models/text/text-range.js";
import { Resources } from "../resources.js";
import { LineResults } from "./line-results.js";
import { Required } from "./required.js";
import type { SearchScope } from "./search-scope.js";
import type { TextSearch } from "./text-search.js";

export class SearchResults implements Disposable {
  private static readonly NO_COLUMNS: readonly number[] = [];

  public readonly search: TextSearch;
  public readonly scope: SearchScope | null;
  private readonly document: TextDocument;
  private readonly stop: () => void;
  private readonly results: LineResults<readonly number[] | null>;

  public constructor(document: TextDocument, search: TextSearch, scope: SearchScope | null = null) {
    this.document = document;
    this.search = search;
    this.scope = scope;
    this.results = new LineResults<readonly number[] | null>(document.lineCount, null, false, t => Object.isNull(t) ? 0 : t.length / Resources.searchColumnsPerMatch);
    this.stop = document.onChange(t => this.results.follow(t));
  }

  public get count(): number {
    return this.results.items.totalWeight;
  }

  public get complete(): boolean {
    return this.results.complete;
  }

  public matchesIn(fromLine: number, toLine: number): IReadOnlyList<TextRange> {
    const matches: List<TextRange> = new List<TextRange>();
    for (let line: number = fromLine; line < Math.min(toLine, this.results.items.count()); line++)
      matches.addRange(this.rangesOf(line));

    return matches;
  }

  public advance(hasTime: () => boolean): boolean {
    let lines: number = 0;
    let readAt: number = this.search.searchedCharacters;
    while (!this.complete) {
      const line: number = this.results.firstUnread;
      this.results.markRead(line);
      this.columnsOf(line);
      if (++lines < Resources.searchLinesPerClockRead && this.search.searchedCharacters - readAt < Resources.searchCharactersPerClockRead)
        continue;
      if (!hasTime())
        break;
      lines = 0;
      readAt = this.search.searchedCharacters;
    }

    return !this.complete;
  }

  public indexOf(range: TextRange): number {
    const line: number = range.start.line;
    const index: number = this.rangesOf(line).findIndex(t => t.equals(range));

    return index === -1 ? -1 : this.results.items.weightBefore(line) + index;
  }

  public next(position: TextPosition): TextRange | null {
    const here: TextRange | undefined = this.rangesOf(position.line).find(t => t.start.compareTo(position) >= 0);
    if (!Object.isUndefined(here))
      return here;
    const after: number = this.lineWithMatchFrom(position.line + 1);
    const line: number = after === -1 ? this.lineWithMatchFrom(0) : after;

    return line === -1 ? null : Required.at(this.rangesOf(line), 0);
  }

  public previous(position: TextPosition): TextRange | null {
    const here: TextRange | undefined = this.rangesOf(position.line).findLast(t => t.start.compareTo(position) < 0);
    if (!Object.isUndefined(here))
      return here;
    const before: number = this.lineWithMatchBefore(position.line);
    const line: number = before === -1 ? this.lineWithMatchBefore(this.results.items.count()) : before;

    return line === -1 ? null : Required.value(this.rangesOf(line).at(-1));
  }

  public nextFound(position: TextPosition): TextRange | null {
    const here: TextRange | undefined = this.rangesOf(position.line).find(t => t.start.compareTo(position) >= 0);
    if (!Object.isUndefined(here))
      return here;
    const after: number = this.results.items.nextWeightedIndex(position.line + 1);
    if (this.results.hasStaleBetween(position.line + 1, after === -1 ? Number.POSITIVE_INFINITY : after) || this.hasUnsearched(Math.max(position.line + 1, this.results.readTo), after))
      return null;
    const line: number = after === -1 && this.complete ? this.results.items.nextWeightedIndex(0) : after;

    return line === -1 ? null : Required.at(this.rangesOf(line), 0);
  }

  public previousFound(position: TextPosition): TextRange | null {
    const here: TextRange | undefined = this.rangesOf(position.line).findLast(t => t.start.compareTo(position) < 0);
    if (!Object.isUndefined(here))
      return here;
    if (!this.complete && this.results.readTo < position.line)
      return null;
    const before: number = this.results.items.previousWeightedIndex(position.line);
    if (this.results.hasStaleBetween(before + 1, position.line))
      return null;
    const line: number = before === -1 && this.complete ? this.results.items.previousWeightedIndex(this.results.items.count()) : before;

    return line === -1 ? null : Required.value(this.rangesOf(line).at(-1));
  }

  public all(): IReadOnlyList<TextRange> {
    this.advance(() => true);
    const matches: List<TextRange> = new List<TextRange>();
    for (let line: number = this.results.items.nextWeightedIndex(0); line !== -1; line = this.results.items.nextWeightedIndex(line)) {
      const end: number = Math.min(line + Resources.tokenChunkLength, this.results.items.count());
      for (; line < end; line++)
        matches.addRange(this.rangesOf(line));
    }

    return matches;
  }

  public [Symbol.dispose](): void {
    this.stop();
  }

  private lineWithMatchFrom(from: number): number {
    for (let line: number = from; line < this.results.items.count(); line++) {
      if (this.complete)
        return this.results.items.nextWeightedIndex(line);
      if (this.columnsOf(line).length > 0)
        return line;
    }

    return -1;
  }

  private lineWithMatchBefore(before: number): number {
    for (let line: number = before - 1; line >= 0; line--) {
      if (this.complete)
        return this.results.items.previousWeightedIndex(line + 1);
      if (this.columnsOf(line).length > 0)
        return line;
    }

    return -1;
  }

  private hasUnsearched(from: number, to: number): boolean {
    for (let line: number = from; line < to; line++) {
      if (Object.isNull(this.results.items.get(line)))
        return true;
    }

    return false;
  }

  private rangesOf(line: number): readonly TextRange[] {
    const columns: readonly number[] = this.columnsOf(line);
    const ranges: TextRange[] = [];
    for (let at: number = 0; at < columns.length; at += Resources.searchColumnsPerMatch)
      ranges.push(TextRange.of(line, Required.at(columns, at), line, Required.at(columns, at + 1)));

    return ranges;
  }

  private columnsOf(line: number): readonly number[] {
    const known: readonly number[] | null = this.results.items.get(line);
    if (!Object.isNull(known))
      return known;
    const columns: readonly number[] = this.columnsInScope(line);
    this.results.items.set(line, columns);

    return columns;
  }

  // A match counts when all of it is in the scope. Its line is searched whole, since what is around a match can decide whether it is one.
  private columnsInScope(line: number): readonly number[] {
    const scope: SearchScope | null = this.scope;
    if (Object.isNull(scope))
      return this.search.columnsIn(this.document, line);
    if (!scope.hasLine(line))
      return SearchResults.NO_COLUMNS;
    const columns: readonly number[] = this.search.columnsIn(this.document, line);
    const kept: number[] = [];
    for (let at: number = 0; at < columns.length; at += Resources.searchColumnsPerMatch) {
      const start: number = Required.at(columns, at);
      const end: number = Required.at(columns, at + 1);
      if (scope.contains(TextRange.of(line, start, line, end)))
        kept.push(start, end);
    }

    return kept;
  }
}
