/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { List } from "@noldova/context.collections";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { EditsOverlapException, type TextChange, TextDocument, TextEdit, TextPosition, TextRange } from "@noldova/code.editor";

import { ReferenceText } from "../../fixtures/reference-text.fixture.js";
import { SeededRandom } from "../../fixtures/seeded-random.fixture.js";
import { TextDocumentFixture } from "../../fixtures/text-document.fixture.js";
import { ChannelWatch } from "../../support/channel-watch.js";
import { ChunkWatch } from "../../support/chunk-watch.js";
import { Expect } from "../../support/expect.js";

@TestClass
export class TextDocumentTests {
  @TestMethod
  public keepsEachLinesBreakAsReadAndWritesTheTextBackUnchanged(): void {
    const document = TextDocument.fromText("a\r\nbb\nc\rd");

    Assert.areEqual(4, document.lineCount);
    Expect.same(["a", "bb", "c", "d"], [0, 1, 2, 3].map(t => document.lineText(t)));
    Expect.same(["\r\n", "\n", "\r", ""], [0, 1, 2, 3].map(t => document.lineEnding(t)));
    Assert.areEqual("a\r\nbb\nc\rd", document.text());
    Assert.areEqual(9, document.length);
    Assert.areEqual(0, document.version);
  }

  @TestMethod
  public hasOneEmptyLineWhenEmpty(): void {
    const document = TextDocument.fromText("");

    Assert.areEqual(1, document.lineCount);
    Assert.areEqual("", document.lineText(0));
    Assert.areEqual(0, document.length);
    Assert.isTrue(document.positionAt(0).equals(new TextPosition(0, 0)));
  }

  @TestMethod
  public mapsOffsetsAndPositionsBothWaysAndAnOffsetInsideACRLFToItsLinesEnd(): void {
    const document = TextDocument.fromText("ab\r\ncd\nef");

    Assert.areEqual(5, document.offsetAt(new TextPosition(1, 1)));
    Assert.isTrue(document.positionAt(5).equals(new TextPosition(1, 1)));
    Assert.isTrue(document.positionAt(3).equals(new TextPosition(0, 2)));
    Assert.isTrue(document.positionAt(4).equals(new TextPosition(1, 0)));
    Assert.isTrue(document.positionAt(9).equals(new TextPosition(2, 2)));
  }

  @TestMethod
  public refusesALineColumnOrOffsetOutsideTheDocument(): void {
    const document = TextDocument.fromText("ab\ncd");

    Expect.throwsWhere(() => document.lineText(2), ArgumentOutOfRangeException, error => error.message.startsWith("Line 2 is outside the document's 2 lines."));
    Assert.throws(() => document.lineEnding(-1), ArgumentOutOfRangeException);
    Expect.throwsWhere(() => document.offsetAt(new TextPosition(1, 3)), ArgumentOutOfRangeException, error => error.message.startsWith("Column 3 is outside line 1, which is 2 characters long."));
    Expect.throwsWhere(() => document.positionAt(6), ArgumentOutOfRangeException, error => error.message.startsWith("Offset 6 is outside the document's 5 characters."));
    Assert.throws(() => document.positionAt(-1), ArgumentOutOfRangeException);
    Assert.throws(() => document.textIn(TextRange.of(0, 0, 2, 0)), ArgumentOutOfRangeException);
  }

  @TestMethod
  public givesTheTextInARangeOnOneLineOrAcrossLines(): void {
    const document = TextDocument.fromText("abc\r\ndef\nghi");

    Assert.areEqual("bc", document.textIn(TextRange.of(0, 1, 0, 3)));
    Assert.areEqual("c\r\ndef\ng", document.textIn(TextRange.of(0, 2, 2, 1)));
    Assert.areEqual("bc\r\nde", document.textIn(TextRange.of(0, 1, 1, 2)));
  }

  @TestMethod
  public appliesAnEditCountsAVersionAndGivesTheEditsOldAndNewRanges(): void {
    const document = TextDocument.fromText("one\ntwo\nthree");

    const change = document.apply(new List([TextDocumentFixture.edit(0, 1, 2, 2, "X\nY")]));

    Assert.areEqual("oX\nYree", document.text());
    Assert.areEqual(1, document.version);
    Assert.areEqual(1, change.version);
    Assert.areEqual(1, change.edits.count());
    const applied = change.edits.tryGet(0);
    Assert.isDefined(applied);
    Assert.isTrue(applied.oldRange.equals(TextRange.of(0, 1, 2, 2)));
    Assert.isTrue(applied.newRange.equals(TextRange.of(0, 1, 1, 1)));
    Assert.areEqual("ne\ntwo\nth", applied.oldText);
    Assert.areEqual("X\nY", applied.text);
  }

  @TestMethod
  public tellsEachListenerOfEveryChangeWithEachEditsOldOffsetUntilItStopsListening(): void {
    const document = TextDocument.fromText("ab\r\ncd");
    const heard: string[] = [];
    const stop = document.onChange(t => heard.push(t.edits.select(e => `${t.version} ${e.oldOffset} ${e.oldText}>${e.text}`).toArray().join(",")));

    document.apply(new List([TextDocumentFixture.edit(1, 1, 1, 2, "D"), TextDocumentFixture.edit(0, 0, 0, 0, "_")]));
    stop();
    document.apply(new List([TextDocumentFixture.edit(0, 0, 0, 1, "")]));

    Expect.same(["1 0 >_,1 5 d>D"], heard);
    Assert.areEqual("b\r\n", document.textBetween(1, 4));
  }

  @TestMethod
  public takesBackAChangeAndMakesItAgainAsChangesOfTheirOwnAndTellsItsListenersWhichChangeEachTookBack(): void {
    const document = TextDocument.fromText("ab\ncd");
    const heard: (TextChange | null)[] = [];
    document.onChange((_, t) => heard.push(t));

    const change = document.apply(new List([TextDocumentFixture.edit(1, 1, 1, 2, "D"), TextDocumentFixture.edit(0, 1, 1, 0, "_")]));
    const undone = document.revert(change);
    Assert.areEqual("ab\ncd", document.text());
    const redone = document.revert(undone);

    Assert.areEqual("a_cD", document.text());
    Expect.same([1, 2, 3], [change.version, undone.version, redone.version]);
    Assert.isTrue(heard.length === 3 && Object.isNull(heard[0]) && heard[1] === change && heard[2] === undone);
  }

  @TestMethod
  public mapsPositionsBeforeInsideAndAfterAChangesEditsToWhereTheyAreAfterIt(): void {
    const change = TextDocument.fromText("abcdef\nabcdefgh\nabcdef\nabc").apply(new List([
      TextDocumentFixture.edit(1, 4, 1, 4, "X\nYZ"), TextDocumentFixture.edit(0, 1, 0, 3, "a"), TextDocumentFixture.edit(1, 6, 2, 2, "Q")]));

    Expect.same(["0:0", "0:2", "0:2", "0:4", "2:2", "2:3", "2:5", "2:7", "3:1", "1:2"],
      [[0, 0], [0, 2], [0, 3], [0, 5], [1, 4], [1, 5], [2, 2], [2, 4], [3, 1], [1, 2]].map(([line, column]) => {
        const mapped = change.map(new TextPosition(line ?? 0, column ?? 0));

        return `${mapped.line}:${mapped.column}`;
      }));
  }

  @TestMethod
  public keepsTheReplacedLinesBreakWhenAnEditEndsOnIt(): void {
    const document = TextDocument.fromText("ab\r\ncd\r\nef");

    document.apply(new List([TextDocumentFixture.edit(0, 1, 1, 1, "Z")]));

    Assert.areEqual("aZd\r\nef", document.text());
  }

  @TestMethod
  public appliesEditsGivenInAnyOrderAgainstTheSameVersionWithEachNewRangeInTheResult(): void {
    const document = TextDocument.fromText("abc\ndef");

    const change = document.apply(new List([TextDocumentFixture.edit(1, 1, 1, 2, "!"), TextDocumentFixture.edit(0, 2, 0, 2, "YY\nZ"), TextDocumentFixture.edit(0, 1, 0, 1, "X")]));

    Assert.areEqual("aXbYY\nZc\nd!f", document.text());
    Expect.same([TextRange.of(0, 1, 0, 2), TextRange.of(0, 3, 1, 1), TextRange.of(2, 1, 2, 2)], change.edits.select(t => t.newRange).toArray());
    Expect.same(["X", "YY\nZ", "!"], change.edits.select(t => document.textIn(t.newRange)).toArray());
  }

  @TestMethod
  public insertsEditsAtTheSamePositionInTheOrderGiven(): void {
    const document = TextDocument.fromText("ab");

    document.apply(new List([TextDocumentFixture.edit(0, 1, 0, 1, "1"), TextDocumentFixture.edit(0, 1, 0, 1, "2")]));

    Assert.areEqual("a12b", document.text());
  }

  @TestMethod
  public refusesOverlappingEditsAndLeavesTheDocumentAsItWas(): void {
    const document = TextDocument.fromText("abcdef");

    Expect.throwsWhere(() => document.apply(new List([TextDocumentFixture.edit(0, 3, 0, 5, "x"), TextDocumentFixture.edit(0, 1, 0, 4, "y")])), EditsOverlapException, error => error.second.start.column === 3);
    Assert.areEqual("abcdef", document.text());
    Assert.areEqual(0, document.version);
  }

  @TestMethod
  public refusesATransactionWithNoEditsOrWithAnEditOutsideTheDocument(): void {
    const document = TextDocument.fromText("abc");

    Assert.throws(() => document.apply(new List<TextEdit>()), ArgumentException);
    Assert.throws(() => document.apply(new List([TextDocumentFixture.edit(0, 0, 0, 4, "")])), ArgumentOutOfRangeException);
    Assert.throws(() => document.apply(new List([TextDocumentFixture.edit(0, 0, 1, 0, "")])), ArgumentOutOfRangeException);
    Assert.areEqual(0, document.version);
  }

  @TestMethod
  public opensADocumentWithoutFindingWhereItsLinesStartAndFindsThemOnlyInTheChunkALineIsReadFrom(): void {
    const text: string = ReferenceText.lines(100_000);

    const watch: ChunkWatch = new ChunkWatch();
    const read: readonly string[] = watch.whileIndexing(() => {
      const document: TextDocument = TextDocument.fromText(text);
      const opened: number = watch.indexedChunks.size;

      return [String(opened), document.lineText(70_000), document.lineText(70_001), document.lineEnding(70_001), String(document.offsetAt(new TextPosition(70_001, 2)) - document.offsetAt(new TextPosition(70_000, 0)))];
    });

    Expect.same(["0", "line 70000", "line 70001", "\n", String("line 70000\n".length + 2)], read);
    Assert.areEqual(1, watch.indexedChunks.size);
  }

  @TestMethod
  public async opensATextInSlicesPausingBetweenThemAndBeforeItReturnsIntoTheSameDocumentAsOpeningItAtOnce(): Promise<void> {
    const texts: readonly string[] = ["", "a\r\nb\rc\n", "x\n".repeat(512), ReferenceText.lines(100_000)];
    const pauses: number[] = [];

    for (const text of texts) {
      let count: number = 0;
      const sliced: TextDocument = await TextDocument.fromTextAsync(text, () => {
        count++;

        return Promise.resolve();
      });
      const whole: TextDocument = TextDocument.fromText(text);
      pauses.push(count);

      Assert.areEqual(text, sliced.text());
      Assert.areEqual(whole.lineCount, sliced.lineCount);
      Assert.areEqual(whole.lineText(whole.lineCount - 1), sliced.lineText(sliced.lineCount - 1));
      Assert.isTrue(sliced.positionAt(text.length).equals(whole.positionAt(text.length)));
    }

    Expect.same([1, 1, 1, 3], pauses);
  }

  @TestMethod
  public async opensATextInSlicesLettingTheTasksQueuedBeforeEachPauseRunWhenItIsGivenNoPause(): Promise<void> {
    const text: string = ReferenceText.lines(300_000);
    const watch: ChannelWatch = new ChannelWatch();

    const sliced: TextDocument = await watch.whileAsync(() => TextDocument.fromTextAsync(text));

    Assert.areEqual(text, sliced.text());
    Assert.areEqual(7, watch.made);
    Assert.areEqual(7, watch.closed);
    Assert.isTrue(watch.tasks >= 6, `${watch.tasks} tasks ran during the 7 pauses.`);
  }

  @TestMethod
  public splitsAChunkThatGrowsPastItsSize(): void {
    const text = ReferenceText.lines(2000);
    const document = TextDocument.fromText(text);
    const inserted = TextDocumentFixture.edit(10, 0, 10, 0, `${ReferenceText.lines(600)}\n`);

    document.apply(new List([inserted]));

    TextDocumentFixture.checkLines(document, ReferenceText.replace(text, inserted));
  }

  @TestMethod
  public dropsTheChunksAnEditEmptiesAndTrimsTheNext(): void {
    const text = ReferenceText.lines(2000);
    const document = TextDocument.fromText(text);
    const removed = TextDocumentFixture.edit(10, 2, 1500, 3, "");

    document.apply(new List([removed]));

    TextDocumentFixture.checkLines(document, ReferenceText.replace(text, removed));
  }

  @TestMethod
  public mergesAChunkThatShrinksBelowAQuarterOfItsSizeIntoTheNextWhenTheyFit(): void {
    const text = ReferenceText.lines(700);
    const document = TextDocument.fromText(text);
    const removed = TextDocumentFixture.edit(0, 0, 450, 0, "");

    document.apply(new List([removed]));

    TextDocumentFixture.checkLines(document, ReferenceText.replace(text, removed));
    document.apply(new List([TextDocumentFixture.edit(10, 0, 10, 0, "x")]));
    Assert.areEqual("xline 460", document.lineText(10));
  }

  @TestMethod
  public keepsASmallChunkWhenItIsTheLastOneOrTheNextIsTooFull(): void {
    const text = ReferenceText.lines(1100);
    const document = TextDocument.fromText(text);
    const last = TextDocumentFixture.edit(1060, 0, 1099, 0, "");
    const first = TextDocumentFixture.edit(0, 0, 450, 0, "");

    document.apply(new List([last]));
    document.apply(new List([first]));

    TextDocumentFixture.checkLines(document, ReferenceText.replace(ReferenceText.replace(text, last), first));
  }

  @TestMethod
  public matchesAPlainStringThroughManyRandomEditsAcrossChunks(): void {
    const random = new SeededRandom(7);
    let text = ReferenceText.lines(800);
    const document = TextDocument.fromText(text);
    for (let round = 0; round < 150; round++) {
      const lines = text.split("\n");
      const startLine = random.next(lines.length);
      const endLine = Math.min(lines.length - 1, startLine + random.next(round % 10 === 0 ? 400 : 3));
      const startColumn = random.next((lines[startLine]?.length ?? 0) + 1);
      const endColumn = endLine === startLine ? startColumn + random.next((lines[endLine]?.length ?? 0) - startColumn + 1) : random.next((lines[endLine]?.length ?? 0) + 1);
      const inserted = round % 7 === 0 ? `${ReferenceText.lines(random.next(600))}\n` : ["", "x", "y\nz", "\n"][random.next(4)] ?? "";
      const change = TextDocumentFixture.edit(startLine, startColumn, endLine, endColumn, inserted);
      document.apply(new List([change]));
      text = ReferenceText.replace(text, change);
    }
    TextDocumentFixture.checkLines(document, text);
  }

  @TestMethod
  public readsEachLinesBreakOffsetAndTheEdgesOfItsPositionsAlikeBeforeAndAfterEditsChangeItsChunks(): void {
    const endings: readonly string[] = ["\n", "\r\n", "\r"];
    let text: string = Array.from({ length: 600 }, (_, i) => `line ${i}${i === 599 ? "" : endings[i % 3]}`).join("");
    const document: TextDocument = TextDocument.fromText(text);
    const check = (): void => {
      const lines: readonly string[] = text.split(/\r\n|\r|\n/);
      const breaks: readonly string[] = [...text.matchAll(/\r\n|\r|\n/g)].map(t => t[0]);
      Assert.areEqual(text, document.text());
      Assert.areEqual(lines.length, document.lineCount);
      const expected: string[] = [];
      const actual: string[] = [];
      let start: number = 0;
      for (const [line, content] of lines.entries()) {
        const ending: string = breaks[line] ?? "";
        expected.push(`${content}|${ending}|${start}`);
        actual.push(`${document.lineText(line)}|${document.lineEnding(line)}|${document.offsetAt(new TextPosition(line, 0))}`);
        for (const column of new Set([0, Math.floor(content.length / 2), content.length, content.length + Math.max(ending.length - 1, 0)])) {
          const position: TextPosition = document.positionAt(start + column);
          expected.push(`${line}:${Math.min(column, content.length)}`);
          actual.push(`${position.line}:${position.column}`);
        }
        start += content.length + ending.length;
      }
      Expect.same(expected, actual);
      Assert.areEqual(text.length, start);
    };

    check();
    for (const change of [TextDocumentFixture.edit(550, 2, 550, 2, "x\r\ny"), TextDocumentFixture.edit(100, 0, 550, 1, ""), TextDocumentFixture.edit(5, 3, 5, 3, `${ReferenceText.lines(520)}\r`)]) {
      document.apply(new List([change]));
      text = ReferenceText.replace(text, change);
      check();
    }
  }

  @TestMethod
  public editsTheMiddleOfA100000LineDocument(): void {
    const document = TextDocument.fromText(ReferenceText.lines(100_000));

    document.apply(new List([TextDocumentFixture.edit(50_000, 4, 50_001, 4, "!")]));

    Assert.areEqual(99_999, document.lineCount);
    Assert.areEqual("line! 50001", document.lineText(50_000));
    Assert.areEqual("line 99999", document.lineText(99_998));
    Assert.isTrue(document.positionAt(document.offsetAt(new TextPosition(70_000, 3))).equals(new TextPosition(70_000, 3)));
  }

  @TestMethod
  public opensA100000LineDocumentCopyingEachCharacterIntoOneChunkAndEditsItsMiddleCopyingOnlyTheChunkTheEditReaches(): void {
    const text: string = ReferenceText.lines(100_000);

    const watch: ChunkWatch = new ChunkWatch();
    const document: TextDocument = watch.whileOpening(() => TextDocument.fromText(text));
    const copied: readonly number[] = watch.sourceLengths;
    watch.whileEditing(() => {
      for (let line: number = 50_000; line < 50_020; line++)
        document.apply(new List([TextDocumentFixture.edit(line, 0, line, 0, "x")]));
    });
    const touched: readonly number[] = watch.replacedLineCounts;

    Assert.areEqual("xline 50019", document.lineText(50_019));
    Assert.areEqual(text.length, copied.reduce((total, t) => total + t, 0));
    Assert.isTrue(copied.length > 100, `Opening made ${copied.length} chunks.`);
    Assert.areEqual(20, touched.length);
    Assert.isTrue(Math.max(...touched) < 1000, `The edits copied chunks of ${touched.join(", ")} lines.`);
  }

  @TestMethod
  public readsEveryLineOfA100000LineDocumentInOrderSearchingForTheChunkOfALineOnlyAfterAJump(): void {
    const text: string = ReferenceText.lines(100_000);
    const document: TextDocument = TextDocument.fromText(text);
    const lines: string[] = [];

    const watch: ChunkWatch = new ChunkWatch();
    watch.whileReading(() => {
      for (let line: number = 0; line < document.lineCount; line++)
        lines.push(document.lineText(line) + document.lineEnding(line));
      lines.push(document.lineText(10));
    });

    Assert.areEqual(text + "line 10", lines.join(""));
    Assert.areEqual(1, watch.searches);
  }

  @TestMethod
  public givesTheTextOfARangeAcrossManyChunksAWholeChunkAtATimeAndAcrossAnEditedChunkAsItsLinesRead(): void {
    const document: TextDocument = TextDocument.fromText(ReferenceText.lines(100_000));
    document.apply(new List([TextDocumentFixture.edit(50_000, 2, 50_001, 1, "\r\n")]));
    const text: string = document.text();
    const range: TextRange = TextRange.of(3, 2, 99_990, 4);

    const watch: ChunkWatch = new ChunkWatch();
    const read: string = watch.whileReading(() => document.textIn(range));

    Assert.areEqual(text.slice(document.offsetAt(range.start), document.offsetAt(range.end)), read);
    Assert.isTrue(watch.lineReads <= 4, `textIn read ${watch.lineReads} lines one at a time.`);
    Assert.isTrue(watch.rangeReads < 400, `textIn read ${watch.rangeReads} ranges of lines.`);
    Assert.isTrue(watch.searches <= 4, `textIn searched for a chunk ${watch.searches} times.`);
  }

  @TestMethod
  public buildsTheTextOfTheDocumentAndOfARangeAcrossAnEditedChunkWithoutJoiningMoreThanAChunkIntoANewString(): void {
    const text: string = ReferenceText.lines(100_000);
    const document: TextDocument = TextDocument.fromText(text);
    const edited: number = document.offsetAt(new TextPosition(50_000, 0));
    const start: number = document.offsetAt(new TextPosition(3, 2));
    document.apply(new List([TextDocumentFixture.edit(50_000, 0, 50_000, 0, "x")]));
    const expected: string = text.slice(0, edited) + "x" + text.slice(edited);
    let range: string = String.empty;

    const watch: ChunkWatch = new ChunkWatch();
    const whole: string = watch.whileReading(() => {
      range = document.textIn(TextRange.of(3, 2, 99_990, 4));

      return document.text();
    });

    Assert.areEqual(expected, whole);
    Assert.areEqual(expected.slice(start, document.offsetAt(new TextPosition(99_990, 4))), range);
    Assert.isTrue(watch.longestJoin < 10_000, `Reading joined ${watch.longestJoin} characters into one new string.`);
  }
}
