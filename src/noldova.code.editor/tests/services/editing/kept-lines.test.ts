/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setImmediate } from "node:timers/promises";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";

import { List } from "@noldova/context.collections";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { type AppliedEdit, EditKind, EditTransaction, type TextChange, TextDocument, TextEdit, TextPosition, TextRange, TextSelection, UndoHistory } from "@noldova/code.editor";
import { LineChunk } from "@noldova/code.editor/models/text/line-chunk.js";

import { ReferenceText } from "../../fixtures/reference-text.fixture.js";
import { SeededRandom } from "../../fixtures/seeded-random.fixture.js";
import { TextDocumentFixture } from "../../fixtures/text-document.fixture.js";
import { ChangeWork } from "../../support/change-work.js";
import { Expect } from "../../support/expect.js";

@TestClass
export class KeptLinesTests {
  private static readonly endings: readonly string[] = ["\n", "\r\n", "\r"];

  @TestMethod
  public putsBackExactlyTheTextWithItsLineBreaksThatALongDeletionOrReplacementTookOutAndRedoesIt(): void {
    const text: string = KeptLinesTests.mixed(3000);
    for (const edit of [
      TextDocumentFixture.edit(0, 0, 2999, 9, ""),
      TextDocumentFixture.edit(0, 0, 2000, 0, ""),
      TextDocumentFixture.edit(700, 3, 2900, 2, ""),
      TextDocumentFixture.edit(512, 0, 1536, 0, "new\r\nlines\r"),
      TextDocumentFixture.edit(1, 2, 2999, 9, "one")
    ]) {
      const document: TextDocument = TextDocument.fromText(text);
      const history: UndoHistory = new UndoHistory(document);
      const edited: string = ReferenceText.replace(text, edit);

      KeptLinesTests.edit(history, [edit]);
      KeptLinesTests.check(document, edited);
      for (let round: number = 0; round < 3; round++) {
        history.undo();
        KeptLinesTests.check(document, text);
        history.redo();
        KeptLinesTests.check(document, edited);
      }
      Assert.areEqual(7, document.version);
    }
  }

  @TestMethod
  public givesTheTextAndLengthOfALongChangeToAListenerThatReadsThem(): void {
    const text: string = KeptLinesTests.mixed(3000);
    const document: TextDocument = TextDocument.fromText(text);
    const range: TextRange = TextRange.of(5, 2, 2500, 4);
    const start: number = document.offsetAt(range.start);
    const removed: string = text.slice(start, document.offsetAt(range.end));

    const change: TextChange = document.apply(new List([new TextEdit(range, "x")]));
    const edit: AppliedEdit = change.edits.first();
    const inverse: TextEdit = change.inverse().first();
    const undone: AppliedEdit = document.apply(change.inverse()).edits.first();

    Expect.same([removed, removed.length, "x", 1, start], [edit.oldText, edit.oldLength, edit.text, edit.length, edit.oldOffset]);
    Expect.same([removed, "5:2-5:3"], [inverse.text, KeptLinesTests.rangeText(inverse.range)]);
    Expect.same(["x", 1, removed, removed.length], [undone.oldText, undone.oldLength, undone.text, undone.length]);
    Expect.same(["5:2-5:3", "5:2-2500:4"], [KeptLinesTests.rangeText(undone.oldRange), KeptLinesTests.rangeText(undone.newRange)]);
  }

  @TestMethod
  public putsBackSeveralLongDeletionsOfOneChangeAlsoTwoThatMeetInOneLine(): void {
    const text: string = KeptLinesTests.mixed(6000);
    const document: TextDocument = TextDocument.fromText(text);
    const history: UndoHistory = new UndoHistory(document);
    const edits: readonly TextEdit[] = [
      TextDocumentFixture.edit(10, 1, 1000, 2, ""),
      TextDocumentFixture.edit(1000, 4, 2100, 3, "a\nb"),
      TextDocumentFixture.edit(2100, 5, 2100, 6, "c"),
      TextDocumentFixture.edit(3000, 0, 5999, 9, "")
    ];
    const edited: string = edits.toReversed().reduce((rest, edit) => ReferenceText.replace(rest, edit), text);

    KeptLinesTests.edit(history, edits);
    KeptLinesTests.check(document, edited);
    history.undo();
    KeptLinesTests.check(document, text);
    history.redo();
    KeptLinesTests.check(document, edited);
  }

  @TestMethod
  public matchesAPlainStringThroughRandomLongEditsUndosAndRedos(): void {
    const random: SeededRandom = new SeededRandom(11);
    const texts: string[] = [KeptLinesTests.mixed(4000).replaceAll(/\r(?!\n)/g, "\n")];
    const document: TextDocument = TextDocument.fromText(texts[0] ?? "");
    const history: UndoHistory = new UndoHistory(document);
    let at: number = 0;
    for (let round: number = 0; round < 200; round++) {
      const turn: number = random.next(5);
      if (turn === 0 && at > 0) {
        history.undo();
        at--;
      }
      else if (turn === 1 && at < texts.length - 1) {
        history.redo();
        at++;
      }
      else {
        const first: number = random.next(document.lineCount);
        const last: number = Math.min(document.lineCount - 1, first + random.next(round % 2 === 0 ? 2500 : 3));
        const startColumn: number = random.next(document.lineText(first).length + 1);
        const endColumn: number = first === last ? document.lineText(last).length : random.next(document.lineText(last).length + 1);
        const inserted: string = round % 3 === 0 ? `${ReferenceText.lines(random.next(2500))}\r\n` : "x";
        const edit: TextEdit = TextDocumentFixture.edit(first, startColumn, last, endColumn, inserted);
        texts.splice(at + 1, texts.length, ReferenceText.replace(texts[at] ?? "", edit));
        KeptLinesTests.edit(history, [edit]);
        at++;
      }
      Assert.areEqual(texts[at], document.text());
    }
    while (history.canUndo) {
      history.undo();
      at--;
      KeptLinesTests.check(document, texts[at] ?? "");
    }
    Assert.areEqual(0, at);
  }

  @TestMethod
  public putsBackEachLineWhenADeletionLeftALoneCarriageReturnBeforeALineFeed(): void {
    const document: TextDocument = TextDocument.fromText("a\rx\nb");
    const history: UndoHistory = new UndoHistory(document);

    KeptLinesTests.edit(history, [TextDocumentFixture.edit(1, 0, 1, 1, "")]);
    const between: readonly string[] = KeptLinesTests.linesOf(document);
    KeptLinesTests.edit(history, [TextDocumentFixture.edit(0, 0, 2, 0, "")]);
    history.undo();
    Expect.same(["a\r", "\n", "b"], between);
    Expect.same(between, KeptLinesTests.linesOf(document));
    history.undo();
    Assert.areEqual("a\rx\nb", document.text());
    history.redo();
    history.redo();
    Assert.areEqual("b", document.text());
    history.undo();
    history.undo();

    Assert.areEqual("a\rx\nb", document.text());
  }

  @TestMethod
  public putsBackTheSameLinesThroughRandomShortEditsUndosAndRedosWithEveryLineBreak(): void {
    const random: SeededRandom = new SeededRandom(23);
    const parts: readonly string[] = ["", "x", "\r", "\n", "\r\n", "y\rz"];
    const document: TextDocument = TextDocument.fromText("a\rb\nc\r\nd\re\nf\r\ng\rh\ni");
    const history: UndoHistory = new UndoHistory(document);
    const states: (readonly string[])[] = [KeptLinesTests.linesOf(document)];
    let at: number = 0;
    for (let round: number = 0; round < 500; round++) {
      const turn: number = random.next(4);
      if (turn === 0 && at > 0) {
        history.undo();
        at--;
      }
      else if (turn === 1 && at < states.length - 1) {
        history.redo();
        at++;
      }
      else {
        const first: number = random.next(document.lineCount);
        const last: number = Math.min(document.lineCount - 1, first + random.next(3));
        const startColumn: number = random.next(document.lineText(first).length + 1);
        const endColumn: number = first === last ? document.lineText(last).length : random.next(document.lineText(last).length + 1);
        KeptLinesTests.edit(history, [TextDocumentFixture.edit(first, startColumn, last, endColumn, parts[random.next(parts.length)] ?? "")]);
        at++;
        states.splice(at, states.length, KeptLinesTests.linesOf(document));
      }
      Expect.same(states[at], KeptLinesTests.linesOf(document));
    }
  }

  @TestMethod
  public deletesNearlyAllOf100000LinesAndPutsThemBackCopyingOnlyTheLinesAroundTheEdges(): void {
    const text: string = ReferenceText.lines(100_000);
    const document: TextDocument = TextDocument.fromText(text);
    const history: UndoHistory = new UndoHistory(document);

    const work: ChangeWork = ChangeWork.of(() => {
      KeptLinesTests.edit(history, [TextDocumentFixture.edit(3, 2, 99_990, 4, "")]);
      history.undo();
      history.redo();
      history.undo();
    });

    Assert.areEqual(text, document.text());
    Assert.isTrue(work.linesCopied < 20_000, `The four changes copied ${work.linesCopied} lines.`);
    Assert.areEqual(2, work.textSplits);
  }

  @TestMethod
  public async letsGoOfTheLinesOfADeletionOnceTheHistoryDropsItsStep(): Promise<void> {
    setFlagsFromString("--expose-gc");
    const collect: () => void = runInNewContext("gc");
    const document: TextDocument = TextDocument.fromText(ReferenceText.lines(3000));
    const history: UndoHistory = new UndoHistory(document);
    const kept: WeakRef<LineChunk>[] = KeptLinesTests.deleteAll(document, history);

    await setImmediate();
    collect();
    const held: number = kept.filter(t => !Object.isUndefined(t.deref())).length;
    history.limit = 0;
    await setImmediate();
    collect();

    Assert.isTrue(held > 0, "The history let go of the lines while it could still put them back.");
    Assert.areEqual(0, kept.filter(t => !Object.isUndefined(t.deref())).length);
    Assert.areEqual("", document.text());
  }

  private static deleteAll(document: TextDocument, history: UndoHistory): WeakRef<LineChunk>[] {
    const chunks: Set<LineChunk> = new Set<LineChunk>();
    const text: LineChunk["text"] = LineChunk.prototype.text;
    LineChunk.prototype.text = function (this: LineChunk): string {
      chunks.add(this);

      return text.call(this);
    };
    try {
      document.text();
    }
    finally {
      LineChunk.prototype.text = text;
    }
    KeptLinesTests.edit(history, [TextDocumentFixture.edit(0, 0, 2999, 9, "")]);

    return [...chunks].map(t => new WeakRef(t));
  }

  private static mixed(lines: number): string {
    return Array.from({ length: lines }, (_, i) => `line ${String(i).padStart(4, "0")}${i === lines - 1 ? "" : KeptLinesTests.endings[i % 3]}`).join("");
  }

  private static edit(history: UndoHistory, edits: readonly TextEdit[]): void {
    const caret: List<TextSelection> = new List([new TextSelection(new TextPosition(0, 0))]);
    history.apply(new EditTransaction(new List(edits), EditKind.Other, 0, caret, caret));
  }

  private static check(document: TextDocument, text: string): void {
    TextDocumentFixture.checkLines(document, text);
    const breaks: readonly string[] = [...text.matchAll(/\r\n|\r|\n/g)].map(t => t[0]);
    const lines: readonly string[] = text.split(/\r\n|\r|\n/).map((t, i) => t + (breaks[i] ?? ""));
    Expect.same(lines, KeptLinesTests.linesOf(document));
  }

  private static linesOf(document: TextDocument): readonly string[] {
    return Array.from({ length: document.lineCount }, (_, i) => document.lineText(i) + document.lineEnding(i));
  }

  private static rangeText(range: TextRange): string {
    return `${range.start.line}:${range.start.column}-${range.end.line}:${range.end.column}`;
  }
}
