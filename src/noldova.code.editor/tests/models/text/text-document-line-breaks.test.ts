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
import { TextDocumentFixture } from "../../fixtures/text-document.fixture.js";
import { Expect } from "../../support/expect.js";

@TestClass
export class TextDocumentLineBreaksTests {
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
