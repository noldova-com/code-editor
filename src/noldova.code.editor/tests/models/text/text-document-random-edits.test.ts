/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { List } from "@noldova/context.collections";
import { TestClass, TestMethod } from "@noldova/context.testing";

import { TextDocument } from "@noldova/code.editor";

import { ReferenceText } from "../../fixtures/reference-text.fixture.js";
import { SeededRandom } from "../../fixtures/seeded-random.fixture.js";
import { TextDocumentFixture } from "../../fixtures/text-document.fixture.js";

@TestClass
export class TextDocumentRandomEditsTests {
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
}
