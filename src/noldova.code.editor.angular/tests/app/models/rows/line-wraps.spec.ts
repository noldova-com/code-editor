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
    expect(breaks).toEqual([1, 3, 1, 2]);
    wraps[Symbol.dispose]();
    broken.mockClear();
    document.apply(new List<TextEdit>([new TextEdit(TextRange.of(0, 0, 0, 0), "x")]));
    expect(broken).not.toHaveBeenCalled();
  });

  it("counts and places the rows as a fresh reading does after each of many random changes, with lines broken before, meanwhile and never", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const breaker: LineBreaker = new LineBreaker(measure, measure.spaceWidth * 10);
    let seed: number = 73;
    const random: (below: number) => number = below => {
      seed = seed * 48_271 % 2_147_483_647;

      return seed % below;
    };
    const texts: readonly string[] = ["", "x", "more words than fit", "\n", "one\ntwo words and more\n", `${"a longer line\n".repeat(1_100)}`];
    for (const lineCount of [4_000, 11_000]) {
      const document: TextDocument = TextDocument.fromText(Array.from({ length: lineCount }, () => random(4) === 0 ? "a line past the width" : "short").join("\n"));
      using wraps = new LineWraps(document, breaker);
      for (let round: number = 0; round < 40; round++) {
        const edits: TextEdit[] = [];
        let line: number = random(Math.min(300, document.lineCount));
        while (line < document.lineCount && edits.length < 6) {
          const end: number = Math.min(document.lineCount - 1, line + (random(12) === 0 ? random(600) : random(2)));
          const from: number = random(document.lineText(line).length + 1);
          const to: number = end === line ? from : random(document.lineText(end).length + 1);
          edits.push(new TextEdit(TextRange.of(line, from, end, to), texts[random(round % 10 === 0 ? 6 : 5)] ?? ""));
          if (end === line && random(3) === 0)
            edits.push(new TextEdit(TextRange.of(line, document.lineText(line).length, line, document.lineText(line).length), texts[random(5)] ?? ""));
          line = end + 1 + random(2) * random(700);
        }
        if (round % 3 === 0) {
          const asked: number = random(document.lineCount);
          wraps.ensure(asked, asked + 1);
        }
        if (round % 3 === 1)
          for (let slices: number = 0; slices < 5; slices++)
            wraps.advance(() => false);
        document.apply(new List<TextEdit>(edits));
      }
      while (wraps.advance(() => true));
      using fresh = new LineWraps(document, breaker);
      fresh.ensure(0, document.lineCount);
      const rowCount: number = fresh.rows.rowOf(document.lineCount);
      const placesOf: (read: LineWraps) => readonly string[] = read => Array.from({ length: rowCount }, (_, row) => {
        const { line, piece } = read.rows.rowAt(row);

        return `${line}:${piece}:${read.rows.rowOf(line)}`;
      });

      expect([...wraps.counts]).toEqual([...fresh.counts]);
      expect(wraps.rows.rowOf(document.lineCount)).toBe(rowCount);
      expect(placesOf(wraps)).toEqual(placesOf(fresh));
      expect(placesOf(fresh).filter(t => t.split(":")[1] === "0").length).toBe(document.lineCount);
    }
  });

  it("places the lines of a change far below another one, which added lines, where a fresh reading does", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const breaker: LineBreaker = new LineBreaker(measure, measure.spaceWidth * 10);
    const document: TextDocument = TextDocument.fromText(Array.from({ length: 4_000 }, (_, i) => i % 7 === 0 ? "a line past the width" : "short").join("\n"));
    using wraps = new LineWraps(document, breaker);
    document.apply(new List<TextEdit>([new TextEdit(TextRange.of(1, 0, 1, 0), "\n\n\n"), new TextEdit(TextRange.of(3_001, 0, 3_001, 0), "also past the width now ")]));
    using fresh = new LineWraps(document, breaker);

    expect(fresh.counts.has(3_004)).toBe(true);
    expect([...wraps.counts]).toEqual([...fresh.counts]);
  });

  it("breaks the lines asked for at once and the rest in slices, which show in one go and are told of before they do", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const document: TextDocument = TextDocument.fromText(Array.from({ length: 20_000 }, () => "0123456789abc").join("\n"));
    const shown: number[] = [];
    let wraps: LineWraps | null = null;
    const told: (change: () => void) => void = change => {
      shown.push(wraps?.counts.size ?? 0);
      change();
    };
    wraps = new LineWraps(document, new LineBreaker(measure, measure.spaceWidth * 10), told);
    const sizes: number[] = [wraps.counts.size];
    wraps.ensure(5_000, 5_001);
    sizes.push(wraps.counts.size);
    wraps.ensure(5_000, 5_001);
    let slices: number = 0;
    const between: Set<number> = new Set<number>();
    while (wraps.advance(() => false)) {
      between.add(wraps.counts.size);
      slices++;
    }
    sizes.push(wraps.counts.size);
    const again: boolean = wraps.advance(() => true);

    expect(sizes).toEqual([0, 512, 20_000]);
    expect([...between]).toEqual([512]);
    expect(slices).toBeGreaterThanOrEqual(20_000 - 512);
    expect(shown).toEqual([0, 512]);
    expect(again).toBe(false);
    wraps[Symbol.dispose]();
  });

  it("shows the lines a slice has broken already when they are asked for, without breaking them again, and breaks nothing between the lines asked for", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const breaker: LineBreaker = new LineBreaker(measure, measure.spaceWidth * 10);
    using wraps = new LineWraps(TextDocument.fromText(Array.from({ length: 20_000 }, () => "0123456789abc").join("\n")), breaker);
    for (let line: number = 0; line < 600; line++)
      wraps.advance(() => false);
    const broken: MockInstance<(text: string) => readonly number[]> = vi.spyOn(breaker, "startsOf");
    const sizes: number[] = [wraps.counts.size];
    wraps.ensure(0, 1);
    sizes.push(wraps.counts.size);
    const again: number = broken.mock.calls.length;
    wraps.ensureLines([0, 15_000, 15_001]);
    wraps.ensureLines([0, 15_000]);
    sizes.push(wraps.counts.size);

    expect(sizes).toEqual([0, 512, 1_024]);
    expect(again).toBe(0);
    expect(broken).toHaveBeenCalledTimes(512);
    expect([wraps.startsOf(0), wraps.startsOf(15_001), wraps.startsOf(9_000)].map(t => t.length)).toEqual([2, 2, 1]);
  });

  it("touches one run of lines for a keystroke, whatever the document's length, and leaves a long paste for the slices", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const breaker: LineBreaker = new LineBreaker(measure, measure.spaceWidth * 10);
    const document: TextDocument = TextDocument.fromText(Array.from({ length: 100_000 }, () => "0123456789abc").join("\n"));
    using wraps = new LineWraps(document, breaker);
    wraps.ensure(0, document.lineCount);
    const before: ReadonlySet<unknown> = new Set<unknown>(wraps.rows.chunks);
    const broken: MockInstance<(text: string) => readonly number[]> = vi.spyOn(breaker, "startsOf");

    document.apply(new List<TextEdit>([new TextEdit(TextRange.of(50_000, 3, 50_000, 3), "x")]));
    expect(broken).toHaveBeenCalledTimes(1);
    expect(wraps.rows.chunks.filter(t => !before.has(t)).length).toBe(1);

    broken.mockClear();
    document.apply(new List<TextEdit>([new TextEdit(TextRange.of(50_000, 3, 50_000, 3), "0123456789abc\n".repeat(30_000))]));
    expect(broken).not.toHaveBeenCalled();
    expect(wraps.counts.size).toBeLessThan(100_000);
    while (wraps.advance(() => true));
    expect(wraps.counts.size).toBe(130_000);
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
