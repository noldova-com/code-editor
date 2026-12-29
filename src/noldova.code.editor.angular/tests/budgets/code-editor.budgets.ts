/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it } from "vitest";

import { LargeFileRun } from "../fixtures/large-file-run.fixture.ts";
import type { StepMeasure } from "../fixtures/step-measure.fixture.ts";
import { StepBudget } from "../fixtures/step-budget.fixture.ts";
import { TimingLimit } from "../fixtures/timing-limit.fixture.ts";

const LINES: number = 1_000_000;
const PLAIN_STEPS: number = 15;
const HIGHLIGHTED_STEPS: number = 6;
const WRAPPED_STEPS: number = 4;
const FOLDED_STEPS: number = 5;
const TIMEOUT: number = 180_000;

describe("CodeEditorComponent on a 1,000,000-line document", () => {
  it("draws its first screen within 1 s, a keystroke's and a scroll frame's work within 16 ms, and blocks the page for no step over 50 ms, each times the shared timing limit factor", async () => {
    const measures: readonly StepMeasure[] = await LargeFileRun.plainAsync(LINES);
    const factor: number = TimingLimit.factor;

    expect(measures).toHaveLength(PLAIN_STEPS);
    expect(StepBudget.overBudget(measures, factor), `Over budget at a limit factor of ${factor}`).toEqual([]);
  }, TIMEOUT);

  it("highlighted, keeps a keystroke's and a scroll frame's work within 16 ms and blocks the page for no step over 50 ms, its first screen included, each times the shared timing limit factor", async () => {
    const measures: readonly StepMeasure[] = await LargeFileRun.highlightedAsync(LINES);
    const factor: number = TimingLimit.factor;

    expect(measures).toHaveLength(HIGHLIGHTED_STEPS);
    expect(StepBudget.overBudget(measures, factor), `Over budget at a limit factor of ${factor}`).toEqual([]);
  }, TIMEOUT);

  it("with wrapped lines, keeps a keystroke's and a scroll frame's work within 16 ms and blocks the page for no step over 50 ms, turning wrap on and a narrower view included, each times the shared timing limit factor", async () => {
    const measures: readonly StepMeasure[] = await LargeFileRun.wrappedAsync(LINES);
    const factor: number = TimingLimit.factor;

    expect(measures).toHaveLength(WRAPPED_STEPS);
    expect(StepBudget.overBudget(measures, factor), `Over budget at a limit factor of ${factor}`).toEqual([]);
  }, TIMEOUT);

  it("with 100,000 headed folds that show their closing lines, keeps a scroll frame's work within 16 ms and blocks the page for no step over 50 ms, closing them all, opening one and moving the caret past them included, each times the shared timing limit factor", async () => {
    const measures: readonly StepMeasure[] = await LargeFileRun.foldedAsync(LINES);
    const factor: number = TimingLimit.factor;

    expect(measures).toHaveLength(FOLDED_STEPS);
    expect(StepBudget.overBudget(measures, factor), `Over budget at a limit factor of ${factor}`).toEqual([]);
  }, TIMEOUT);
});
