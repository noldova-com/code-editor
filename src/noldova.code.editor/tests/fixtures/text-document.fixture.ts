/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert } from "@noldova/context.testing";

import { type TextDocument, TextEdit, TextPosition, TextRange } from "@noldova/code.editor";

import { ReferenceText } from "./reference-text.fixture.js";

export class TextDocumentFixture {
  public static edit(startLine: number, startColumn: number, endLine: number, endColumn: number, text: string): TextEdit {
    return new TextEdit(TextRange.of(startLine, startColumn, endLine, endColumn), text);
  }

  public static checkLines(document: TextDocument, text: string): void {
    Assert.areEqual(text, document.text());
    Assert.areEqual(text.length, document.length);
    const lines = text.split(/\r\n|\r|\n/);
    Assert.areEqual(lines.length, document.lineCount);
    for (const line of [0, Math.floor(lines.length / 2), lines.length - 1]) {
      Assert.areEqual(lines[line], document.lineText(line));
      const position = new TextPosition(line, 0);
      Assert.areEqual(ReferenceText.offsetAt(text, position), document.offsetAt(position));
      Assert.isTrue(document.positionAt(ReferenceText.offsetAt(text, position)).equals(position));
    }
  }
}
