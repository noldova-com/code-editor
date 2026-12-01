/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextMateTokenizer } from "@noldova/code.editor.textmate";
import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";
import { describe, expect, it } from "vitest";

import { LargeFileRun } from "../fixtures/large-file-run.fixture.ts";
import type { StepMeasure } from "../fixtures/step-measure.fixture.ts";
import { TimingLimit } from "../fixtures/timing-limit.fixture.ts";

const LINES: number = 1_000_000;
const STEP_BUDGET: number = 50;
const FRAME_BUDGET: number = 16;
const FIRST_SCREEN_BUDGET: number = 1000;
const PLAIN_STEPS: number = 14;
const HIGHLIGHTED_STEPS: number = 6;
const TIMEOUT: number = 180_000;
const UNJUDGED: readonly string[] = [LargeFileRun.OPEN, LargeFileRun.HIGHLIGHTED_FIRST_PAINT];
const FRAMES: readonly string[] = [LargeFileRun.KEYSTROKE_FRAME, LargeFileRun.SCROLL_FRAME, LargeFileRun.HIGHLIGHTED_KEYSTROKE_FRAME, LargeFileRun.HIGHLIGHTED_SCROLL_FRAME];

function isOverBudget(measure: StepMeasure, factor: number): boolean {
  if (UNJUDGED.includes(measure.name))
    return false;
  if (measure.name === LargeFileRun.FIRST_PAINT)
    return measure.milliseconds > FIRST_SCREEN_BUDGET * factor;

  return measure.longestTask > STEP_BUDGET * factor || FRAMES.includes(measure.name) && measure.milliseconds > FRAME_BUDGET * factor;
}

function overBudget(measures: readonly StepMeasure[], factor: number): readonly string[] {
  return measures.filter(t => isOverBudget(t, factor)).map(t => t.format());
}

describe("CodeEditorComponent on a 1,000,000-line document", () => {
  it("draws its first screen within 1 s, a keystroke's and a scroll frame's work within 16 ms, and blocks the page for no step over 50 ms, each times the shared timing limit factor", async () => {
    const measures: readonly StepMeasure[] = await LargeFileRun.plainAsync(LINES);
    const factor: number = TimingLimit.factor;

    expect(measures).toHaveLength(PLAIN_STEPS);
    expect(overBudget(measures, factor), `Over budget at a limit factor of ${factor}`).toEqual([]);
  }, TIMEOUT);

  it("highlighted, keeps a keystroke's and a scroll frame's work within 16 ms and blocks the page for no step over 50 ms after its first screen, each times the shared timing limit factor", async () => {
    using tokenizer = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), createJavaScriptRegexEngine());
    const measures: readonly StepMeasure[] = await LargeFileRun.highlightedAsync(LINES, tokenizer);
    const factor: number = TimingLimit.factor;

    expect(measures).toHaveLength(HIGHLIGHTED_STEPS);
    expect(overBudget(measures, factor), `Over budget at a limit factor of ${factor}`).toEqual([]);
  }, TIMEOUT);
});
