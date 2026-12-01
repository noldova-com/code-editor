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

import { LargeFileRun } from "../../../fixtures/large-file-run.fixture.ts";
import type { StepMeasure } from "../../../fixtures/step-measure.fixture.ts";
import { TimingLimit } from "../../../fixtures/timing-limit.fixture.ts";

const LINES: number = 1_000_000;
const STEP_BUDGET: number = 50;
const FIRST_SCREEN_BUDGET: number = 1000;
const PLAIN_STEPS: number = 12;
const HIGHLIGHTED_STEPS: number = 4;
const TIMEOUT: number = 180_000;

describe("CodeEditorComponent on a 1,000,000-line document", () => {
  it("draws its first screen within 1 s and blocks the page for no step over 50 ms, each times the shared timing limit factor", async () => {
    const measures: readonly StepMeasure[] = await LargeFileRun.plainAsync(LINES);
    const factor: number = TimingLimit.factor;

    const slow: readonly string[] = measures
      .filter(t => t.name === LargeFileRun.FIRST_PAINT ? t.milliseconds > FIRST_SCREEN_BUDGET * factor : t.name !== LargeFileRun.OPEN && t.longestTask > STEP_BUDGET * factor)
      .map(t => t.format());

    expect(measures).toHaveLength(PLAIN_STEPS);
    expect(slow, `Over budget at a limit factor of ${factor}`).toEqual([]);
  }, TIMEOUT);

  it("highlighted, blocks the page for no step over 50 ms times the shared timing limit factor after its first screen", async () => {
    using tokenizer = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), createJavaScriptRegexEngine());
    const measures: readonly StepMeasure[] = await LargeFileRun.highlightedAsync(LINES, tokenizer);
    const factor: number = TimingLimit.factor;

    const slow: readonly string[] = measures
      .filter(t => t.name !== LargeFileRun.HIGHLIGHTED_FIRST_PAINT && t.longestTask > STEP_BUDGET * factor)
      .map(t => t.format());

    expect(measures).toHaveLength(HIGHLIGHTED_STEPS);
    expect(slow, `Over budget at a limit factor of ${factor}`).toEqual([]);
  }, TIMEOUT);
});
