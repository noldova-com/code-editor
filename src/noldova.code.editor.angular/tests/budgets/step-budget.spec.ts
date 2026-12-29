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
import { TraceCpu } from "../fixtures/trace-cpu.fixture.ts";

const FIND: string = "find a word only on the last line";
const SCREEN: string = "the first screen";
const FACTOR: number = 2;
const SCREEN_BUDGET: number = 100;

describe("StepBudget", () => {
  it("fails a step whose longest task is over 50 ms times the factor only when that task's CPU time on the page's main thread is too, and names both", () => {
    const stalled: StepMeasure = new StepMeasure(FIND, 900, 276, new TraceCpu(8, 300));
    const nearly: StepMeasure = new StepMeasure(FIND, 900, 120, new TraceCpu(99, 300));
    const busy: StepMeasure = new StepMeasure(FIND, 900, 120, new TraceCpu(101, 300));
    const frame: StepMeasure = new StepMeasure(LargeFileRun.KEYSTROKE_FRAME, 40, 40, new TraceCpu(30, 400), true);

    expect(StepBudget.overBudget([stalled, nearly, busy, frame], FACTOR)).toEqual([
      "find a word only on the last line: 900 ms, 300 ms of it on the CPU, longest task 120 ms, most CPU time in a task 101 ms",
      "a keystroke in the middle, the slowest of 20, work before the frame: 40 ms, 400 ms on the CPU over all its frames, longest task 40 ms, most CPU time in a task 30 ms"
    ]);
  });

  it("fails a total time over its budget times the factor only when the page's main thread spent over that limit on the CPU in it too, and names both", () => {
    const stalled: StepMeasure = new StepMeasure(SCREEN, 393, 0, new TraceCpu(30, 60));
    const nearly: StepMeasure = new StepMeasure(SCREEN, 250, 0, new TraceCpu(190, 199));
    const busy: StepMeasure = new StepMeasure(SCREEN, 250, 0, new TraceCpu(190, 201));
    const paintStalled: StepMeasure = new StepMeasure(LargeFileRun.FIRST_PAINT, 2100, 0, new TraceCpu(40, 300));
    const paintBusy: StepMeasure = new StepMeasure(LargeFileRun.FIRST_PAINT, 2100, 0, new TraceCpu(40, 2050));

    expect(StepBudget.overTotal([stalled, nearly, busy], SCREEN_BUDGET, FACTOR)).toEqual([
      "the first screen: 250 ms, 201 ms of it on the CPU, longest task 0 ms, most CPU time in a task 190 ms"
    ]);
    expect(StepBudget.overBudget([paintStalled, paintBusy], FACTOR)).toEqual([
      "first paint: 2100 ms, 2050 ms of it on the CPU, longest task 0 ms, most CPU time in a task 40 ms"
    ]);
  });

  it("judges a repeated step by the repeat with the middle CPU time in a task, so slow ones fail it only when most are slow", () => {
    // The CPU time of each repeat's longest task, then its elapsed time, which a stalled runner makes longer.
    const middleOf = (repeats: readonly (readonly [number, number])[]): StepMeasure => StepMeasure.middleOf(repeats.map(([cpu, task]) => new StepMeasure(FIND, 900, task, new TraceCpu(cpu, 300))));

    expect(StepBudget.overBudget([middleOf([[102, 102], [45, 105], [101, 101], [30, 200], [60, 150]])], FACTOR)).toEqual([]);
    expect(StepBudget.overBudget([middleOf([[102, 102], [45, 105], [101, 101], [30, 200], [103, 150]])], FACTOR)).toEqual([
      "find a word only on the last line: 900 ms, 300 ms of it on the CPU, longest task 101 ms, most CPU time in a task 101 ms"
    ]);
    expect(() => StepMeasure.middleOf([])).toThrow("The step was not measured.");
  });
});
