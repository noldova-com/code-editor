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

import { EditsOverlapException, TextDocument, TextEdit, TextPosition, TextRange } from "@noldova/code.editor";

import { ReferenceText } from "../../fixtures/reference-text.fixture.js";
import { TextDocumentFixture } from "../../fixtures/text-document.fixture.js";
import { ChannelWatch } from "../../support/channel-watch.js";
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
}
