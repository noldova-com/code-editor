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
import { StepBudget } from "../fixtures/step-budget.fixture.ts";
import { StepMeasure } from "../fixtures/step-measure.fixture.ts";

const FIND: string = "find a word only on the last line";
const FACTOR: number = 2;

describe("StepBudget", () => {
  it("fails a step whose longest task is over 50 ms times the factor only when that task's CPU time on the page's main thread is too, and names both", () => {
    const stalled: StepMeasure = new StepMeasure(FIND, 900, 276, 8);
    const nearly: StepMeasure = new StepMeasure(FIND, 900, 120, 99);
    const busy: StepMeasure = new StepMeasure(FIND, 900, 120, 101);
    const frame: StepMeasure = new StepMeasure(LargeFileRun.KEYSTROKE_FRAME, 40, 40, 0);

    expect(StepBudget.overBudget([stalled, nearly, busy, frame], FACTOR)).toEqual([
      "find a word only on the last line: 900 ms, longest task 120 ms, most CPU time in a task 101 ms",
      "a keystroke in the middle, the slowest of 20, work before the frame: 40 ms, longest task 40 ms, most CPU time in a task 0 ms"
    ]);
  });
});
