/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { List } from "@noldova/context.collections";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { TextDocument } from "@noldova/code.editor";

import { ReferenceText } from "../../fixtures/reference-text.fixture.js";
import { TextDocumentFixture } from "../../fixtures/text-document.fixture.js";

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
}
