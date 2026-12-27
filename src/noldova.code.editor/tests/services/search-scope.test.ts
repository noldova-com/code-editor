/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type IReadOnlyList, List } from "@noldova/context.collections";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { SearchQuery, SearchResults, SearchScope, type TextChange, TextDocument, TextEdit, TextPosition, TextRange, TextSearch } from "@noldova/code.editor";

import { CountingSearch } from "../fixtures/counting-search.fixture.js";
import { Expect } from "../support/expect.js";

@TestClass
export class SearchScopeTests {
  @TestMethod
  public takesARangeInALineAsItIsAndTheLinesOfALongerOneWholeInOrderJoinedAndWithoutEmptyOnes(): void {
    const document: TextDocument = TextDocument.fromText("one two\nthree\nfour\nfive six\nseven");
    using scope = SearchScopeTests.scopeOf(document, [3, 0, 3, 4], [0, 4, 0, 7], [4, 2, 4, 2]);
    using lines = SearchScopeTests.scopeOf(document, [2, 1, 3, 2], [0, 4, 2, 0], [3, 1, 3, 3]);
    using apart = SearchScopeTests.scopeOf(document, [0, 0, 0, 2], [0, 1, 0, 3], [0, 5, 0, 6]);

    Expect.same(["0:4-0:7", "3:0-3:4"], SearchScopeTests.spans(scope.ranges));
    Expect.same(["0:0-1:5", "2:0-3:8"], SearchScopeTests.spans(lines.ranges));
    Expect.same(["0:0-0:3", "0:5-0:6"], SearchScopeTests.spans(apart.ranges));
  }

  @TestMethod
  public givesThePartsThatReachALineWholeAndNoneForALineOutsideIt(): void {
    const document: TextDocument = TextDocument.fromText("one two\nthree\nfour\nfive six\nseven");
    using scope = SearchScopeTests.scopeOf(document, [1, 0, 1, 1], [1, 3, 1, 4], [2, 0, 3, 8]);

    Expect.same([[], ["1:0-1:1", "1:3-1:4"], ["2:0-3:8"], ["2:0-3:8"], []], [0, 1, 2, 3, 4].map(t => SearchScopeTests.spans(scope.rangesOn(t))));
  }

  @TestMethod
  public growsWithTextTypedInItOrAtItsEndsMovesWithTextBeforeItAndStaysAsTextAfterItChanges(): void {
    const document: TextDocument = TextDocument.fromText("aa bb cc\ndd");
    using scope = SearchScopeTests.scopeOf(document, [0, 3, 0, 5]);
    const after = (range: readonly number[], text: string): string => {
      document.apply(new List([new TextEdit(SearchScopeTests.rangeOf(range), text)]));

      return SearchScopeTests.spans(scope.ranges).map(t => `${t} ${scope.ranges.select(r => document.textIn(r)).toArray().join("|")}`).join();
    };

    Expect.same("0:3-0:6 bxb", after([0, 4, 0, 4], "x"));
    Expect.same("0:3-0:8 <bxb>", [after([0, 3, 0, 3], "<"), after([0, 7, 0, 7], ">")][1]);
    Expect.same("1:3-1:8 <bxb>", after([0, 0, 0, 0], "\n"));
    Expect.same("1:3-1:8 <bxb>", after([1, 9, 2, 0], ""));
    Expect.same("1:3-1:6 new", after([1, 3, 1, 8], "new"));
    Expect.same("1:1-1:4 zew", after([1, 1, 1, 4], "z"));
    document.apply(new List([new TextEdit(TextRange.of(0, 0, 1, 7), "")]));
    Expect.same(["0:0-0:0"], SearchScopeTests.spans(scope.ranges));
  }

  @TestMethod
  public keepsTextsThatStoodSideBySideThroughUndoAndRedoOfTheirRemoval(): void {
    const document: TextDocument = TextDocument.fromText("foofoo bar");
    const search: TextSearch = new TextSearch(new SearchQuery("foo"));
    using scope = SearchScopeTests.scopeOf(document, [0, 0, 0, 10]);
    using results = new SearchResults(document, search, scope);

    const removed: TextChange = document.apply(search.replaceEdits(document, results.all(), ""));
    Expect.same([["0:0-0:4"], 0], [SearchScopeTests.spans(scope.ranges), results.all().count()]);
    const restored: TextChange = document.apply(removed.inverse());
    Expect.same([["0:0-0:10"], ["0:0-0:3", "0:3-0:6"]], [SearchScopeTests.spans(scope.ranges), SearchScopeTests.spans(results.all())]);
    const again: TextChange = document.apply(restored.inverse());
    Expect.same(["0:0-0:4"], SearchScopeTests.spans(scope.ranges));
    document.apply(again.inverse());
    Expect.same(["0:0-0:3", "0:3-0:6"], SearchScopeTests.spans(results.all()));
  }

  @TestMethod
  public joinsPartsThatMeetOnceTheTextBetweenThemIsRemovedOrReplacedFromOneIntoTheOther(): void {
    const joins = (edit: readonly number[], text: string, query: string, joined: string, found: string, replaced: string): void => {
      const document: TextDocument = TextDocument.fromText("a b/c d");
      const search: TextSearch = new TextSearch(new SearchQuery(query));
      using scope = SearchScopeTests.scopeOf(document, [0, 0, 0, 3], [0, 4, 0, 7]);
      using results = new SearchResults(document, search, scope);
      Assert.areEqual(0, results.all().count());

      document.apply(new List([new TextEdit(SearchScopeTests.rangeOf(edit), text)]));

      Expect.same([[joined], [found], 1], [SearchScopeTests.spans(scope.ranges), SearchScopeTests.spans(results.all()), results.count]);
      document.apply(search.replaceEdits(document, results.all(), "-"));
      Assert.areEqual(replaced, document.text());
    };

    joins([0, 3, 0, 4], "", "bc", "0:0-0:6", "0:2-0:4", "a - d");
    joins([0, 2, 0, 5], "x", "a x d", "0:0-0:5", "0:0-0:5", "-");
  }

  @TestMethod
  public stopsFollowingTheDocumentOnceDisposed(): void {
    const document: TextDocument = TextDocument.fromText("aa bb");
    const scope: SearchScope = SearchScopeTests.scopeOf(document, [0, 3, 0, 5]);

    scope[Symbol.dispose]();
    document.apply(new List([new TextEdit(TextRange.of(0, 0, 0, 0), "x")]));

    Expect.same(["0:3-0:5"], SearchScopeTests.spans(scope.ranges));
  }

  @TestMethod
  public keepsTheMatchesAndTheStepsBetweenThemToTheScopeSearchingOnlyItsLines(): void {
    const document: TextDocument = TextDocument.fromText("foo foo\nfoo\nbar foo\nfoo foo foo\nfoo");
    const search: CountingSearch = new CountingSearch(new SearchQuery("foo"));
    using scope = SearchScopeTests.scopeOf(document, [1, 1, 2, 3], [3, 2, 3, 8]);
    using results = new SearchResults(document, search, scope);
    using whole = new SearchResults(document, search);

    Expect.same([scope, null], [results.scope, whole.scope]);
    Expect.same(["1:0-1:3", "2:4-2:7", "3:4-3:7"], SearchScopeTests.spans(results.all()));
    Expect.same([1, 2, 3], search.searched);
    Expect.same([3, true, 1], [results.count, results.complete, results.indexOf(TextRange.of(2, 4, 2, 7))]);
    Expect.same(["1:0-1:3", "3:4-3:7"], SearchScopeTests.spans([results.next(new TextPosition(4, 0)), results.previous(new TextPosition(0, 5))]));
  }

  @TestMethod
  public searchesEachPartFromItsOwnStartInItsWholeLine(): void {
    const found = (text: string, query: SearchQuery, ...ranges: readonly (readonly number[])[]): readonly string[] => {
      const document: TextDocument = TextDocument.fromText(text);
      using scope = SearchScopeTests.scopeOf(document, ...ranges);
      using results = new SearchResults(document, new TextSearch(query), scope);

      return SearchScopeTests.spans(results.all());
    };

    Expect.same(["0:2-0:5"], found("a a a", new SearchQuery("a a"), [0, 2, 0, 5]));
    Expect.same(["0:2-0:7"], found("a a a a a", new SearchQuery("a a a"), [0, 0, 0, 1], [0, 2, 0, 7]));
    Expect.same(["0:0-0:1", "0:4-0:5"], found("a b a", new SearchQuery("a"), [0, 0, 0, 1], [0, 2, 0, 3], [0, 4, 0, 5]));
    Expect.same(["0:5-0:8"], found("xfoo foo", new SearchQuery("foo", false, false, true), [0, 1, 0, 8]));
    Expect.same(["0:3-0:4"], found("a xa ab", new SearchQuery("(?<=x)a(?= )", true), [0, 3, 0, 4], [0, 5, 0, 6]));
    Expect.same(["0:3-0:4"], found("a\u{1F600}b", new SearchQuery("b*", true), [0, 0, 0, 4]));
    Expect.same([[], []], [found("a b", new SearchQuery("c"), [0, 0, 0, 1], [0, 2, 0, 3]), found("a b", new SearchQuery(""), [0, 0, 0, 3])]);
  }

  @TestMethod
  public stepsToAMatchThatOneBeforeTheScopeOverlapsAndReplacesIt(): void {
    const document: TextDocument = TextDocument.fromText("a a a\na a");
    const search: TextSearch = new TextSearch(new SearchQuery("a a"));
    using scope = SearchScopeTests.scopeOf(document, [0, 2, 0, 5]);
    using results = new SearchResults(document, search, scope);

    Expect.same(["0:2-0:5", "0:2-0:5"], SearchScopeTests.spans([results.next(new TextPosition(0, 0)), results.previous(new TextPosition(1, 3))]));
    Expect.same([1, 0], [results.count, results.indexOf(TextRange.of(0, 2, 0, 5))]);
    document.apply(search.replaceEdits(document, results.all(), "b"));
    Assert.areEqual("a b\na a", document.text());
  }

  @TestMethod
  public countsAMatchAtAPartsStartAndEndOnlyWhenItIsWholeInThePart(): void {
    const emoji: string = "\u{1F600}";
    const literal = (text: string): SearchQuery => new SearchQuery(text);
    const regex = (text: string): SearchQuery => new SearchQuery(text, true);
    const atStart = (text: string, column: number, query: SearchQuery): readonly string[] => SearchScopeTests.foundIn(text, query, column, text.length);
    const atEnd = (text: string, column: number, query: SearchQuery): readonly string[] => SearchScopeTests.foundIn(text, query, 0, column);

    Expect.same(["2-5"], atStart("a a a", 2, literal("a a")));
    Expect.same(["1-3"], atStart("aab", 1, regex("a+b")));
    Expect.same([["2-4"], ["2-3"]], [atStart(`${emoji}${emoji}`, 1, literal(emoji)), atStart(`${emoji}X`, 1, regex("."))]);
    Expect.same(["4-8"], atStart("cat bird", 2, regex("cat bird|bird")));

    Expect.same([["0-3"], ["0-3"], []], [3, 4, 2].map(t => atEnd("a a a", t, literal("a a"))));
    Expect.same([["0-1"], []], [atEnd("baa", 2, regex("b|a+")), atEnd("aaa", 2, regex("a+"))]);
    Expect.same([[], ["0-1"]], [atEnd(emoji, 1, literal(emoji)), atEnd(`X${emoji}`, 2, regex("."))]);
    Expect.same(["4-8"], atEnd("cat bird dog", 8, regex("cat bird dog|bird")));
  }

  @TestMethod
  public findsInEveryPartOfALineWhatThePatternFindsAtEachOfItsCharactersInTheWholeLine(): void {
    const emoji: string = "\u{1F600}";
    const texts: readonly string[] = ["a a a a", "cat bird dog cat bird", `${emoji}a${emoji}${emoji} aa${emoji}`, "xfoo foo_foo foo"];
    const queries: readonly SearchQuery[] = [new SearchQuery("a a"), new SearchQuery(emoji), new SearchQuery("foo", false, false, true),
      ...[".", "a+", "a*", ".*", "cat bird dog|bird", "bird|cat bird", "(?<=a) a", "a(?= )", `${emoji}a|a${emoji}|.`].map(t => new SearchQuery(t, true))];

    for (const text of texts)
      for (const query of queries)
        for (let from: number = 0; from < text.length; from++)
          for (let to: number = from + 1; to <= text.length; to++)
            Expect.same(SearchScopeTests.expectedIn(text, query, from, to), SearchScopeTests.foundIn(text, query, from, to));
  }

  @TestMethod
  public findsAMatchThatFitsBehindOneThatReachesPastTheScopeStepsToItAndReplacesIt(): void {
    const document: TextDocument = TextDocument.fromText("cat bird dog cat bird");
    const search: TextSearch = new TextSearch(new SearchQuery("cat bird dog|bird", true));
    using scope = SearchScopeTests.scopeOf(document, [0, 0, 0, 8], [0, 13, 0, 21]);
    using results = new SearchResults(document, search, scope);

    Expect.same(["0:4-0:8", "0:17-0:21"], SearchScopeTests.spans(results.all()));
    Expect.same([2, "0:4-0:8", "0:4-0:8"], [results.count, ...SearchScopeTests.spans([results.next(new TextPosition(0, 0)), results.previous(new TextPosition(0, 17))])]);
    document.apply(search.replaceEdits(document, results.all(), "ant"));
    Assert.areEqual("cat ant dog cat ant", document.text());
  }

  @TestMethod
  public stopsLookingBehindMatchesThatReachPastTheScopeOnceTheyTookTooManyCharacters(): void {
    const countAfter = (length: number): number => {
      const document: TextDocument = TextDocument.fromText(`${"a".repeat(length)}bc b`);
      using scope = SearchScopeTests.scopeOf(document, [0, 0, 0, length + 1], [0, length + 3, 0, length + 4]);
      using results = new SearchResults(document, new TextSearch(new SearchQuery("a+bc|b", true)), scope);

      return results.all().count();
    };

    Expect.same([2, 1], [countAfter(100), countAfter(10_000)]);
  }

  @TestMethod
  public findsWhatAnEditBringsIntoTheScopeAndReplacesOnlyInIt(): void {
    const document: TextDocument = TextDocument.fromText("foo\nfoo x\ny foo\nfoo");
    const search: TextSearch = new TextSearch(new SearchQuery("foo"));
    using scope = SearchScopeTests.scopeOf(document, [1, 0, 2, 1]);
    using results = new SearchResults(document, search, scope);

    Assert.areEqual(2, results.all().count());
    document.apply(new List([new TextEdit(TextRange.of(1, 5, 1, 5), "\nfoo foo")]));
    Expect.same(["1:0-1:3", "2:0-2:3", "2:4-2:7", "3:2-3:5"], SearchScopeTests.spans(results.all()));
    document.apply(search.replaceEdits(document, results.all(), "foo foo"));

    Assert.areEqual("foo\nfoo foo x\nfoo foo foo foo\ny foo foo\nfoo", document.text());
    Assert.areEqual(8, results.all().count());
  }

  private static foundIn(text: string, query: SearchQuery, from: number, to: number): readonly string[] {
    const document: TextDocument = TextDocument.fromText(text);
    using scope = SearchScopeTests.scopeOf(document, [0, from, 0, to]);
    using results = new SearchResults(document, new TextSearch(query), scope);

    return results.all().select(t => `${t.start.column}-${t.end.column}`).toArray();
  }

  // Tries the pattern at each character of the part by itself, in the whole line.
  private static expectedIn(text: string, query: SearchQuery, from: number, to: number): readonly string[] {
    const word: string = "[\\p{L}\\p{N}_]";
    const pattern: RegExp = new RegExp(query.isWholeWord ? `(?<!${word})(?:${query.text})(?!${word})` : query.text, "uyi");
    const found: string[] = [];
    let free: number = from;
    let start: number = 0;
    for (const character of text) {
      pattern.lastIndex = start;
      const end: number = start + (pattern.exec(text)?.[0] ?? "").length;
      if (start >= free && end > start && end <= to) {
        found.push(`${start}-${end}`);
        free = end;
      }
      start += character.length;
    }

    return found;
  }

  private static scopeOf(document: TextDocument, ...ranges: readonly (readonly number[])[]): SearchScope {
    return new SearchScope(document, new List<TextRange>(ranges.map(t => SearchScopeTests.rangeOf(t))));
  }

  private static rangeOf(range: readonly number[]): TextRange {
    return TextRange.of(range[0] ?? 0, range[1] ?? 0, range[2] ?? 0, range[3] ?? 0);
  }

  private static spans(ranges: IReadOnlyList<TextRange> | readonly (TextRange | null)[]): readonly string[] {
    return [...ranges].map(t => Object.isNull(t) ? "none" : `${t.start.line}:${t.start.column}-${t.end.line}:${t.end.column}`);
  }
}
