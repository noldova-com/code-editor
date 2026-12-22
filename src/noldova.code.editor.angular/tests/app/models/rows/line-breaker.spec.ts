/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { LineBreaker } from "../../../../src/app/models/rows/line-breaker.ts";
import type { TextMeasure } from "../../../../src/app/models/text-measure.ts";
import { TextProbe } from "../../../fixtures/text-probe.fixture.ts";

describe("LineBreaker", () => {
  const family: string = "\u{1f468}\u200d\u{1f469}\u200d\u{1f467}\u200d\u{1f466}";
  const england: string = "\u{1f3f4}\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}";

  it("keeps a line that fits whole, and breaks a longer one after the last space that fits, or where the width ends without one", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const breaker: LineBreaker = new LineBreaker(measure, measure.spaceWidth * 10);

    expect(measure.cellWidth).toBeCloseTo(measure.spaceWidth, 3);
    expect(breaker.startsOf("")).toBe(LineBreaker.unbroken);
    expect(breaker.startsOf("0123456789")).toBe(LineBreaker.unbroken);
    expect(TextProbe.pieces("one two three four", breaker.startsOf("one two three four"))).toEqual(["one two ", "three four"]);
    expect(TextProbe.pieces("0123456789abcdefghijXY", breaker.startsOf("0123456789abcdefghijXY"))).toEqual(["0123456789", "abcdefghij", "XY"]);
  });

  it("never breaks inside the indent, so a long word after it starts on the first row", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const breaker: LineBreaker = new LineBreaker(measure, measure.spaceWidth * 10);

    expect(TextProbe.pieces("    abcdefghij", breaker.startsOf("    abcdefghij"))).toEqual(["    abcdef", "ghij"]);
  });

  it("measures tabs, wide characters and a proportional font, so every row fits and none cuts a character of several code units", () => {
    for (const font of [TextProbe.monospace, TextProbe.proportional]) {
      const measure: TextMeasure = TextProbe.measure(font);
      const width: number = measure.spaceWidth * 24;
      const breaker: LineBreaker = new LineBreaker(measure, width);
      for (const text of ["\tone\ttwo\tthree\tfour\tfive\tsix\tseven", "漢字".repeat(40), "\u{1f600}".repeat(40), "\u{1f468}\u200d\u{1f469}\u200d\u{1f467}".repeat(20),
        family.repeat(40), england.repeat(40), "e\u0301".repeat(90),
        "wide WWWW and narrow iiii words in one line, again and again"]) {
        const pieces: readonly string[] = TextProbe.pieces(text, breaker.startsOf(text));

        expect(pieces.length, text).toBeGreaterThan(1);
        expect(pieces.join("")).toBe(text);
        expect(pieces.filter(t => measure.x(t, t.length) > width), text).toEqual([]);
        expect(pieces.reduce((a, t) => a + [...new Intl.Segmenter().segment(t)].length, 0), text).toBe([...new Intl.Segmenter().segment(text)].length);
      }
    }
  });

  it("breaks accents, Cyrillic, Chinese, Japanese, Korean and tabs where measuring the whole row would, though it adds up each letter's width", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const width: number = measure.spaceWidth * 24;
    const breaker: LineBreaker = new LineBreaker(measure, width);
    for (const text of ["é accented café words, again and again, over the whole line", "Длинная строка из многих слов, снова и снова, до самого конца", "漢字かな交じり文、".repeat(12), "한국어 문장입니다 ".repeat(10),
      "\tif (first && second)\t{ return third.fourth(fifth); }\t// tail"]) {
      const starts: readonly number[] = breaker.startsOf(text);

      expect(starts.length, text).toBeGreaterThan(1);
      starts.forEach((start, i) => {
        const end: number = starts[i + 1] ?? text.length;
        const fits: number = start + measure.columnWithin(text.slice(start), width);

        expect(end, text).toBeLessThanOrEqual(fits);
        expect(end === text.length || end === fits || /\s/u.test(text.charAt(end - 1)), `${text} at ${end} of ${fits}`).toBe(true);
      });
    }
  });

  it("puts at least one whole character on each row of a view narrower than it", () => {
    const measure: TextMeasure = TextProbe.measure(TextProbe.monospace);
    const breaker: LineBreaker = new LineBreaker(measure, 1);

    expect(TextProbe.pieces("abc", breaker.startsOf("abc"))).toEqual(["a", "b", "c"]);
    expect(TextProbe.pieces("\u{1f600}\u{1f600}", breaker.startsOf("\u{1f600}\u{1f600}"))).toEqual(["\u{1f600}", "\u{1f600}"]);
    expect(TextProbe.pieces(`${family}${england}`, breaker.startsOf(`${family}${england}`))).toEqual([family, england]);
  });
});
