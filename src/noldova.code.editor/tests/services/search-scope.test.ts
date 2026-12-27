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

import { SearchQuery, SearchResults, SearchScope, TextDocument, TextEdit, TextPosition, TextRange, TextSearch } from "@noldova/code.editor";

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
  public saysWhichLinesItReachesAndWhichRangesAreWhollyInIt(): void {
    const document: TextDocument = TextDocument.fromText("one two\nthree\nfour\nfive six\nseven");
    using scope = SearchScopeTests.scopeOf(document, [1, 1, 1, 4], [2, 0, 3, 8]);

    Expect.same([false, true, true, true, false], [0, 1, 2, 3, 4].map(t => scope.hasLine(t)));
    Expect.same([true, false, false, true, false], [[1, 1, 1, 4], [1, 0, 1, 2], [1, 3, 1, 5], [3, 0, 3, 8], [0, 0, 0, 1]].map(t => scope.contains(SearchScopeTests.rangeOf(t))));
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
    Expect.same([["0:0-0:0"], false], [SearchScopeTests.spans(scope.ranges), scope.contains(TextRange.of(0, 0, 0, 1))]);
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
