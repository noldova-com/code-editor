/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type IReadOnlyList, List } from "@noldova/context.collections";
import { InvalidOperationException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { EditorSession, type LineTokens, PositionMapper, SearchQuery, SearchResults, TextDocument, TextEdit, TextPosition, TextRange, TextSearch, TextSelection, TokenCache, UndoHistory } from "@noldova/code.editor";

import { DepthState } from "../fixtures/depth-state.fixture.js";
import { DepthTokenizer } from "../fixtures/depth-tokenizer.fixture.js";
import { RandomEdits } from "../fixtures/random-edits.fixture.js";
import { TextDocumentFixture } from "../fixtures/text-document.fixture.js";
import { ChangeWork } from "../support/change-work.js";
import { Expect } from "../support/expect.js";

@TestClass
export class ManyEditsTests {
  @TestMethod
  public takesManyRandomEditsAtOnceAsAPlainStringDoesAndTheirInverseGivesTheTextBack(): void {
    const random: RandomEdits = new RandomEdits(11);
    const document: TextDocument = TextDocument.fromText(ManyEditsTests.textOf(3000));

    for (let round: number = 0; round < 40; round++) {
      const before: string = document.text();
      const edits: IReadOnlyList<TextEdit> = random.in(document);
      const expected: string = RandomEdits.applied(document, edits);
      const carets: readonly number[] = [...[...edits].flatMap(t => [t.range.start, t.range.end]).map(t => document.offsetAt(t)), ...Array.from({ length: 20 }, () => random.offsetIn(document))];
      const mapper: PositionMapper = new PositionMapper(edits);
      const mapped: readonly TextPosition[] = carets.map(t => mapper.map(document.positionAt(t)));
      const moved: readonly number[] = carets.map(t => RandomEdits.mapped(document, edits, t));
      const inverse: IReadOnlyList<TextEdit> = document.apply(edits).inverse();
      TextDocumentFixture.checkLines(document, expected);
      Expect.same(moved, mapped.map(t => document.offsetAt(t)));
      if (round % 2 === 0) {
        document.apply(inverse);
        TextDocumentFixture.checkLines(document, before);
      }
      ManyEditsTests.refill(document);
    }
  }

  @TestMethod
  public keepsTheMatchesAndTheTokensOfEveryLineThroughManyRandomEditsAtOnceReadToTheEndOrNot(): void {
    const random: RandomEdits = new RandomEdits(23);
    const document: TextDocument = TextDocument.fromText(ManyEditsTests.textOf(3000));
    const search: TextSearch = new TextSearch(new SearchQuery("foo"));
    using results = new SearchResults(document, search);
    using cache = new TokenCache(document, new DepthTokenizer());

    for (let round: number = 0; round < 40; round++) {
      let searches: number = random.number(61);
      let lines: number = random.number(3001);
      results.advance(() => --searches > 0);
      cache.advance(() => --lines > 0);
      document.apply(random.in(document));
      ManyEditsTests.refill(document);
      if (round % 5 !== 0)
        continue;
      using fresh = new TokenCache(document, new DepthTokenizer());
      Expect.same(ManyEditsTests.kindsOf(fresh, document), ManyEditsTests.kindsOf(cache, document));
      Expect.same(ManyEditsTests.spansOf(search.findAll(document)), ManyEditsTests.spansOf(results.all()));
      Assert.areEqual(search.findAll(document).count(), results.count);
    }
  }

  @TestMethod
  public replacesEveryMatchAsOneUndoStepWithTheCaretsAndTheCountOfMatchesAsWithOneReplacementAtATime(): void {
    const document: TextDocument = TextDocument.fromText("foo a foo\nb\nfoo");
    const session: EditorSession = new EditorSession(document, new UndoHistory(document));
    const search: TextSearch = new TextSearch(new SearchQuery("foo"));
    using results = new SearchResults(document, search);
    session.select(new List<TextSelection>([new TextSelection(new TextPosition(1, 1))]));

    Assert.areEqual(true, session.replace(search.replaceEdits(document, results.all(), "foo\nfoo"), 1));

    Assert.areEqual("foo\nfoo a foo\nfoo\nb\nfoo\nfoo", document.text());
    Expect.same(["1:3", "2:3", "5:3"], ManyEditsTests.caretsOf(session));
    Expect.same([6, 6], [results.all().count(), results.count]);
    Expect.same([true, false], [session.undo(), session.history.canUndo]);
    Expect.same(["foo a foo\nb\nfoo", 3, 3], [document.text(), results.all().count(), results.count]);
    Assert.areEqual(true, session.redo());
    Expect.same(["foo\nfoo a foo\nfoo\nb\nfoo\nfoo", ["1:3", "2:3", "5:3"]], [document.text(), ManyEditsTests.caretsOf(session)]);
  }

  @TestMethod
  public doesNoMoreThanTwiceTheWorkForTwiceTheReplacementsAndNeverPassesOverTheMatchesForEachOfThem(): void {
    for (const replacement of ["other", "two\nlines"]) {
      const some: ChangeWork = ManyEditsTests.replaceAllAndUndo(1000, replacement);
      const twice: ChangeWork = ManyEditsTests.replaceAllAndUndo(2000, replacement);

      Assert.isTrue(twice.chunkReads <= some.chunkReads * 2.2, `The lines were looked up or renumbered ${some.chunkReads} times, then ${twice.chunkReads}.`);
      Assert.isTrue(twice.chunkCopies <= some.chunkCopies * 2.2, `The chunks were copied ${some.chunkCopies} times, then ${twice.chunkCopies}.`);
      Assert.isTrue(twice.chunkCopies < 200, `The chunks were copied ${twice.chunkCopies} times.`);
      Assert.isTrue(twice.textSplits <= 2000 * 4, `The new texts were split ${twice.textSplits} times.`);
      Assert.isTrue(twice.listPasses <= 20, `The lines' matches and tokens were passed over ${twice.listPasses} times.`);
    }
  }

  private static replaceAllAndUndo(count: number, replacement: string): ChangeWork {
    const text: string = Array.from({ length: count * 2 }, (_, i) => i % 2 === 0 ? `foo ${i}` : `bar ${i}`).join("\n");
    const document: TextDocument = TextDocument.fromText(text);
    const session: EditorSession = new EditorSession(document, new UndoHistory(document));
    const search: TextSearch = new TextSearch(new SearchQuery("foo"));
    using results = new SearchResults(document, search);
    using cache = new TokenCache(document, new DepthTokenizer());
    cache.advance(() => true);
    const edits: IReadOnlyList<TextEdit> = search.replaceEdits(document, results.all(), replacement);

    const work: ChangeWork = ChangeWork.of(() => {
      session.replace(edits, 1);
      session.undo();
    });

    Expect.same([text, count], [document.text(), results.all().count()]);

    return work;
  }

  // The random edits take out more than they put in: a document they made small is filled up again in its middle.
  private static refill(document: TextDocument): void {
    if (document.lineCount > 2000)
      return;
    const middle: TextPosition = document.positionAt(Math.floor(document.length / 2));
    document.apply(new List<TextEdit>([new TextEdit(new TextRange(middle, middle), ManyEditsTests.textOf(2500))]));
  }

  private static textOf(lines: number): string {
    return Array.from({ length: lines }, (_, i) => i % 3 === 0 ? `foo ${i} foo` : i % 7 === 0 ? `( ${i}` : i % 11 === 0 ? `) ${i}` : `bar ${i}`).join("\n");
  }

  private static kindsOf(cache: TokenCache, document: TextDocument): readonly string[] {
    cache.advance(() => true);

    return Array.from({ length: document.lineCount }, (_, i) => ManyEditsTests.kindOf(cache.tokensOf(i)));
  }

  private static kindOf(line: LineTokens): string {
    const { endState }: LineTokens = line;
    if (!(endState instanceof DepthState))
      throw new InvalidOperationException("The line was not read to its end.");

    return `${line.tokens.get(0).type} ${endState.depth}`;
  }

  private static spansOf(ranges: Iterable<TextRange>): readonly string[] {
    return [...ranges].map(t => `${t.start.line}:${t.start.column}-${t.end.line}:${t.end.column}`);
  }

  private static caretsOf(session: EditorSession): readonly string[] {
    return session.selections.select(t => `${t.head.line}:${t.head.column}`).toArray();
  }
}
