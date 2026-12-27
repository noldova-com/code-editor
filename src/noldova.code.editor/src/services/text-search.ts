/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type IReadOnlyList, List } from "@noldova/context.collections";
import { ExceptionOptions } from "@noldova/context.exceptions";

import { SearchPatternException } from "../exceptions/search-pattern.exception.js";
import type { SearchQuery } from "../models/search-query.js";
import type { TextDocument } from "../models/text/text-document.js";
import { TextEdit } from "../models/text/text-edit.js";
import type { TextPosition } from "../models/text/text-position.js";
import { TextRange } from "../models/text/text-range.js";
import { Resources } from "../resources.js";
import { ReplacementText } from "./replacement-text.js";
import { Required } from "./required.js";

export class TextSearch {
  private static readonly NO_COLUMNS: readonly number[] = [];
  private static readonly SURROGATE_PAIR_START: number = 0x10000;

  private readonly pattern: RegExp | null;
  private readonly replacePattern: RegExp | null;
  private searchedLength: number = 0;

  public constructor(query: SearchQuery) {
    this.pattern = query.text === String.empty ? null : TextSearch.compile(query, Resources.searchFlags);
    this.replacePattern = query.isRegex && query.text !== String.empty ? TextSearch.compile(query, Resources.replaceFlags) : null;
  }

  public findAll(document: TextDocument, fromLine: number = 0, toLine: number = document.lineCount): IReadOnlyList<TextRange> {
    const matches: List<TextRange> = new List<TextRange>();
    for (let line = fromLine; line < Math.min(toLine, document.lineCount); line++)
      matches.addRange(this.inLine(document, line));

    return matches;
  }

  public get searchedCharacters(): number {
    return this.searchedLength;
  }

  public columnsIn(document: TextDocument, line: number): readonly number[] {
    const pattern: RegExp | null = this.pattern;
    if (Object.isNull(pattern))
      return TextSearch.NO_COLUMNS;
    const text: string = document.lineText(line);
    this.searchedLength += text.length;
    let columns: number[] | null = null;
    pattern.lastIndex = 0;
    for (let match: RegExpExecArray | null = pattern.exec(text); !Object.isNull(match); match = pattern.exec(text)) {
      const end: number = match.index + Required.at(match, 0).length;
      if (end === match.index)
        pattern.lastIndex = TextSearch.columnAfter(text, end);
      else if (Object.isNull(columns))
        columns = [match.index, end];
      else
        columns.push(match.index, end);
    }

    return columns ?? TextSearch.NO_COLUMNS;
  }

  // The matches in the ranges, which are in order and apart. A match is in a range when it starts at the range's start or after it
  // and ends at its end or before it, by whole characters.
  // At the start, the search begins at the range's first whole character, so a match before the range takes nothing from it.
  // At the end, a match that reaches over it doesn't count and isn't made shorter; the search goes on from the next character.
  // What a pattern finds at a character is what it finds there in the whole line, as what is around can decide it.
  // A pattern that takes the rest of a very long line from every character would read it again each time, so that has a limit.
  public columnsWithin(document: TextDocument, line: number, ranges: Iterable<TextRange>): readonly number[] {
    const pattern: RegExp | null = this.pattern;
    if (Object.isNull(pattern))
      return TextSearch.NO_COLUMNS;
    const text: string = document.lineText(line);
    this.searchedLength += text.length;
    const columns: number[] = [];
    let match: RegExpExecArray | null = null;
    for (const range of ranges) {
      let crossedLength: number = 0;
      const from: number = range.start.line === line ? TextSearch.wholeColumn(text, range.start.column) : 0;
      const to: number = range.end.line === line ? range.end.column : text.length;
      if (Object.isNull(match) || match.index < from)
        match = TextSearch.matchFrom(pattern, text, from);
      while (!Object.isNull(match) && match.index < to && crossedLength < Resources.searchCrossedCharacters) {
        const end: number = match.index + Required.at(match, 0).length;
        const isWhole: boolean = end > match.index && end <= to;
        if (isWhole)
          columns.push(match.index, end);
        else
          crossedLength += end - match.index;
        match = TextSearch.matchFrom(pattern, text, isWhole ? end : TextSearch.columnAfter(text, match.index));
      }
      this.searchedLength += crossedLength;
      if (Object.isNull(match))
        break;
    }

    return columns;
  }

  public next(document: TextDocument, position: TextPosition): TextRange | null {
    const matches: IReadOnlyList<TextRange> = this.findAll(document);

    return matches.firstOrDefault(t => t.start.compareTo(position) >= 0) ?? matches.firstOrDefault() ?? null;
  }

  public previous(document: TextDocument, position: TextPosition): TextRange | null {
    const matches: IReadOnlyList<TextRange> = this.findAll(document);

    return matches.lastOrDefault(t => t.start.compareTo(position) < 0) ?? matches.lastOrDefault() ?? null;
  }

  public replaceEdits(document: TextDocument, matches: IReadOnlyList<TextRange>, replacement: string): IReadOnlyList<TextEdit> {
    return matches.select(t => new TextEdit(t, this.replacementFor(document, t, replacement))).toList();
  }

  // The match is found again in its whole line, as what is around it can decide whether, and by which alternative, it matches.
  private replacementFor(document: TextDocument, range: TextRange, replacement: string): string {
    const pattern: RegExp | null = this.replacePattern;
    if (Object.isNull(pattern))
      return replacement;
    pattern.lastIndex = range.start.column;
    const match: RegExpExecArray | null = pattern.exec(document.lineText(range.start.line));
    const found: string = document.textIn(range);

    return Object.isNull(match) || match[0] !== found ? found : ReplacementText.of(match, replacement);
  }

  private inLine(document: TextDocument, line: number): readonly TextRange[] {
    const columns: readonly number[] = this.columnsIn(document, line);
    const matches: TextRange[] = [];
    for (let at: number = 0; at < columns.length; at += Resources.searchColumnsPerMatch)
      matches.push(TextRange.of(line, Required.at(columns, at), line, Required.at(columns, at + 1)));

    return matches;
  }

  private static matchFrom(pattern: RegExp, text: string, column: number): RegExpExecArray | null {
    pattern.lastIndex = column;

    return pattern.exec(text);
  }

  // A Unicode pattern started between the halves of a character finds one that starts before it.
  private static wholeColumn(text: string, column: number): number {
    return (text.codePointAt(column - 1) ?? 0) >= TextSearch.SURROGATE_PAIR_START ? column + 1 : column;
  }

  private static columnAfter(text: string, column: number): number {
    return column + ((text.codePointAt(column) ?? 0) >= TextSearch.SURROGATE_PAIR_START ? Resources.surrogatePairLength : 1);
  }

  private static compile(query: SearchQuery, flags: string): RegExp {
    const source: string = query.isRegex ? query.text : query.text.replace(Resources.regexSpecialPattern, Resources.regexEscape);
    const wrapped: string = query.isWholeWord ? Resources.wordBefore + Resources.groupStart + source + Resources.groupEnd + Resources.wordAfter : source;
    try {
      return new RegExp(wrapped, flags + (query.isCaseSensitive ? String.empty : Resources.ignoreCaseFlag));
    }
    catch (error) {
      throw new SearchPatternException(query.text, String(error), new ExceptionOptions(error));
    }
  }
}
