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
import { ChunkWatch } from "../../support/chunk-watch.js";

@TestClass
export class LargeTextDocumentTests {
  @TestMethod
  public editsTheMiddleOfA1000000LineDocument(): void {
    const document = TextDocument.fromText(ReferenceText.lines(1_000_000));

    document.apply(new List([TextDocumentFixture.edit(500_000, 4, 500_001, 4, "!")]));

    Assert.areEqual(999_999, document.lineCount);
    Assert.areEqual("line! 500001", document.lineText(500_000));
    Assert.areEqual("line 999999", document.lineText(999_998));
    Assert.isTrue(document.positionAt(document.offsetAt(new TextPosition(700_000, 3))).equals(new TextPosition(700_000, 3)));
  }

  @TestMethod
  public opensA1000000LineDocumentCopyingEachCharacterIntoOneChunkAndEditsItsMiddleCopyingOnlyTheChunkTheEditReaches(): void {
    const text: string = ReferenceText.lines(1_000_000);

    const watch: ChunkWatch = new ChunkWatch();
    const document: TextDocument = watch.whileOpening(() => TextDocument.fromText(text));
    const copied: readonly number[] = watch.sourceLengths;
    watch.whileEditing(() => {
      for (let line: number = 500_000; line < 500_020; line++)
        document.apply(new List([TextDocumentFixture.edit(line, 0, line, 0, "x")]));
    });
    const touched: readonly number[] = watch.replacedLineCounts;

    Assert.areEqual("xline 500019", document.lineText(500_019));
    Assert.areEqual(text.length, copied.reduce((total, t) => total + t, 0));
    Assert.isTrue(copied.length > 1000, `Opening made ${copied.length} chunks.`);
    Assert.areEqual(20, touched.length);
    Assert.isTrue(Math.max(...touched) < 1000, `The edits copied chunks of ${touched.join(", ")} lines.`);
  }
}
