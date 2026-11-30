/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { List } from "@noldova/context.collections";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { TextDocument, TextPosition } from "@noldova/code.editor";

import { ReferenceText } from "../../fixtures/reference-text.fixture.js";
import { SeededRandom } from "../../fixtures/seeded-random.fixture.js";
import { TextDocumentFixture } from "../../fixtures/text-document.fixture.js";
import { Expect } from "../../support/expect.js";

@TestClass
export class TextDocumentChunksTests {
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
    let text = ReferenceText.lines(1500);
    const document = TextDocument.fromText(text);
    for (let round = 0; round < 300; round++) {
      const lines = text.split("\n");
      const startLine = random.next(lines.length);
      const endLine = Math.min(lines.length - 1, startLine + random.next(round % 10 === 0 ? 700 : 3));
      const startColumn = random.next((lines[startLine]?.length ?? 0) + 1);
      const endColumn = endLine === startLine ? startColumn + random.next((lines[endLine]?.length ?? 0) - startColumn + 1) : random.next((lines[endLine]?.length ?? 0) + 1);
      const inserted = round % 7 === 0 ? `${ReferenceText.lines(random.next(900))}\n` : ["", "x", "y\nz", "\n"][random.next(4)] ?? "";
      const change = TextDocumentFixture.edit(startLine, startColumn, endLine, endColumn, inserted);
      document.apply(new List([change]));
      text = ReferenceText.replace(text, change);
    }
    TextDocumentFixture.checkLines(document, text);
  }

  @TestMethod
  public readsEveryLineBreakOffsetAndPositionOfAnOpenedTextAlikeBeforeAndAfterEditsChangeItsChunks(): void {
    const endings: readonly string[] = ["\n", "\r\n", "\r"];
    let text: string = Array.from({ length: 1300 }, (_, i) => `line ${i}${i === 1299 ? "" : endings[i % 3]}`).join("");
    const document: TextDocument = TextDocument.fromText(text);
    const check = (): void => {
      const lines: readonly string[] = text.split(/\r\n|\r|\n/);
      const breaks: readonly string[] = [...text.matchAll(/\r\n|\r|\n/g)].map(t => t[0]);
      Assert.areEqual(text, document.text());
      Assert.areEqual(lines.length, document.lineCount);
      let start: number = 0;
      for (const [line, expected] of lines.entries()) {
        const ending: string = breaks[line] ?? "";
        Expect.same([expected, ending, start], [document.lineText(line), document.lineEnding(line), document.offsetAt(new TextPosition(line, 0))]);
        for (let column: number = 0; column <= expected.length + Math.max(ending.length - 1, 0); column++)
          Assert.isTrue(document.positionAt(start + column).equals(new TextPosition(line, Math.min(column, expected.length))));
        start += expected.length + ending.length;
      }
      Assert.areEqual(text.length, start);
    };

    check();
    for (const change of [TextDocumentFixture.edit(600, 2, 600, 2, "x\r\ny"), TextDocumentFixture.edit(100, 0, 700, 1, ""), TextDocumentFixture.edit(5, 3, 5, 3, `${ReferenceText.lines(700)}\r`)]) {
      document.apply(new List([change]));
      text = ReferenceText.replace(text, change);
      check();
    }
  }
}
