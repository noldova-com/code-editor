/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TextDocument, TextEdit, TextPosition, TextRange } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it, type MockInstance, vi } from "vitest";

import { LineBreaker } from "../../../../src/app/models/rows/line-breaker.ts";
import { LineWraps } from "../../../../src/app/models/rows/line-wraps.ts";
import type { TextMeasure } from "../../../../src/app/models/text-measure.ts";
import { TextProbe } from "../../../fixtures/text-probe.fixture.ts";

describe("LineWraps", () => {
  it("follows each edit as if it had read the whole document again, but breaks only the lines the edit reaches, until it's disposed", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const breaker: LineBreaker = new LineBreaker(measure, measure.spaceWidth * 10);
    const document: TextDocument = TextDocument.fromText(["short", "a line of four words", "short", "0123456789abc", "end", "one more long line here"].join("\n"));
    const wraps: LineWraps = new LineWraps(document, breaker);
    const broken: MockInstance<(text: string) => readonly number[]> = vi.spyOn(breaker, "startsOf");
    const followed: (readonly (readonly [number, number])[])[] = [];
    const read: (readonly (readonly [number, number])[])[] = [];
    const breaks: number[] = [];
    for (const edits of [
      [new TextEdit(TextRange.of(0, 5, 0, 5), " grows past it")],
      [new TextEdit(TextRange.of(1, 2, 1, 2), "\nnew\n")],
      [new TextEdit(TextRange.of(0, 0, 2, 0), "")],
      [new TextEdit(TextRange.of(0, 0, 0, 1), "x"), new TextEdit(TextRange.of(3, 0, 3, 13), "x")]
    ]) {
      broken.mockClear();
      document.apply(new List<TextEdit>(edits));
      breaks.push(broken.mock.calls.length);
      followed.push([...wraps.counts]);
      using fresh = new LineWraps(document, breaker);
      read.push([...fresh.counts]);
    }

    expect(followed).toEqual(read);
    expect(breaks).toEqual([1, 3, 1, 4]);
    wraps[Symbol.dispose]();
    broken.mockClear();
    document.apply(new List<TextEdit>([new TextEdit(TextRange.of(0, 0, 0, 0), "x")]));
    expect(broken).not.toHaveBeenCalled();
  });

  it("follows one change of 130,000 edits", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const document: TextDocument = TextDocument.fromText("a\nb\nc");
    using wraps = new LineWraps(document, new LineBreaker(measure, measure.spaceWidth * 10));
    const edits: List<TextEdit> = new List<TextEdit>(Array.from({ length: 130_000 }, () => new TextEdit(TextRange.of(0, 0, 0, 0), "")));
    edits.add(new TextEdit(TextRange.of(1, 1, 1, 1), " and words past the width"));

    document.apply(edits);

    expect([...wraps.counts]).toEqual([[1, 4]]);
  });

  it("moves a caret by rows, onto the column it aims for or the last one that stays on the row, and past the first or last row to the text's ends", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    using wraps = new LineWraps(TextDocument.fromText("0123456789abcdefghijXY\nab\none two three four"), new LineBreaker(measure, measure.spaceWidth * 10));
    const moved: (line: number, column: number, rows: number, goal: number) => string = (line, column, rows, goal) => {
      const to: TextPosition = wraps.moved(new TextPosition(line, column), rows, goal);

      return `${to.line}:${to.column}`;
    };

    expect([wraps.goalOf(new TextPosition(0, 9)), wraps.goalOf(new TextPosition(0, 10)), wraps.goalOf(new TextPosition(0, 22))]).toEqual([9, 0, 2]);
    expect([moved(0, 5, 1, 5), moved(0, 15, 1, 5), moved(0, 22, 1, 5), moved(1, 2, 1, 9), moved(2, 7, 1, 9)]).toEqual(["0:15", "0:22", "1:2", "2:7", "2:17"]);
    expect([moved(2, 17, -1, 9), moved(2, 7, -1, 9), moved(1, 2, -1, 9), moved(0, 22, -1, 9)]).toEqual(["2:7", "1:2", "0:22", "0:19"]);
    expect([moved(0, 5, -1, 5), moved(0, 15, -9, 5), moved(2, 17, 1, 9), moved(0, 5, 99, 5), moved(2, 3, 0, 3)]).toEqual(["0:0", "0:5", "2:18", "2:13", "2:3"]);
  });

  it("keeps a caret aimed past a row that ends in a character of two code units before that character, not inside it", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const text: string = "\u{1f600}".repeat(30);
    using wraps = new LineWraps(TextDocument.fromText(text), new LineBreaker(measure, measure.x(text, 20)));
    const second: number = wraps.startsOf(0)[1] ?? 0;

    expect(second).toBeGreaterThan(2);
    expect(wraps.moved(new TextPosition(0, second), -1, 99).column).toBe(second - 2);
  });
});
