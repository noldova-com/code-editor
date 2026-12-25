/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestClass, TestMethod } from "@noldova/context.testing";

import { LineSplit } from "@noldova/code.editor";
import { LineBreaks } from "@noldova/code.editor/models/text/line-breaks.js";

import { Expect } from "../../support/expect.js";

@TestClass
export class LineBreaksTests {
  @TestMethod
  public countsTheBreaksAndTheTextAfterThemAsTheLinesOfTheTextGiveThem(): void {
    const parts = ["", "a", "\n", "\r", "\r\n", "bc"];
    const texts = parts.flatMap(a => parts.flatMap(b => parts.flatMap(c => parts.map(d => a + b + c + d))));

    Expect.same(texts.map(t => {
      const lines = LineSplit.of(t).texts.toArray();

      return [t, lines.length - 1, lines.at(-1)?.length];
    }), texts.map(t => {
      const { count, tailLength } = LineBreaks.of(t);

      return [t, count, tailLength];
    }));
  }
}
