/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it } from "vitest";

import { BusyTask } from "../fixtures/busy-task.fixture.ts";
import { LargeFileRun } from "../fixtures/large-file-run.fixture.ts";
import type { StepMeasure } from "../fixtures/step-measure.fixture.ts";
import { StepTrace } from "../fixtures/step-trace.fixture.ts";
import type { TraceCpu } from "../fixtures/trace-cpu.fixture.ts";

const BUSY: number = 120;
const SPIN: number = 50;
const SPINS: number = 3;
const LINES: number = 2000;
const DISPATCHED: readonly string[] = ["copy", "keydown", "scroll"];

describe("StepTrace", () => {
  it("measures the CPU time of the page's busiest main-thread task and the total of its tasks in the timed wait", async () => {
    const spinTask: BusyTask = await BusyTask.calibrateAsync(SPIN);
    const idle: StepTrace = await StepTrace.startAsync();
    idle.markStart();
    idle.markStop();
    const quiet: TraceCpu = await idle.endAsync();
    const trace: StepTrace = await StepTrace.startAsync();
    trace.markStart();
    for (let task: number = 0; task < SPINS; task += 1)
      await spinTask.runInTaskAsync();
    trace.markStop();
    const busy: TraceCpu = await trace.endAsync();

    expect([quiet.longestTask, quiet.total].every(t => t < SPIN / 2)).toBe(true);
    expect(busy.longestTask).toBeGreaterThan(SPIN / 2);
    expect(busy.longestTask).toBeLessThan(SPIN * SPINS / 2);
    expect(busy.total).toBeGreaterThan(SPIN * SPINS / 2);
  });

  it("totals a step's CPU time over its timed wait through LargeFileRun, and leaves out a busy frame after it", async () => {
    const spinTask: BusyTask = await BusyTask.calibrateAsync(SPIN);
    const busyTask: BusyTask = await BusyTask.calibrateAsync(BUSY);
    const tasks: StepMeasure = await LargeFileRun.measureAsync("three busy tasks", async () => {
      for (let task: number = 0; task < SPINS; task += 1)
        await spinTask.runInTaskAsync();
    });
    const after: StepMeasure = await LargeFileRun.measureAsync("a busy frame after the step", () => {
      requestAnimationFrame(() => busyTask.run());

      return Promise.resolve();
    });

    expect(tasks.cpu.longestTask).toBeLessThan(SPIN * SPINS / 2);
    expect(tasks.cpu.total).toBeGreaterThan(SPIN * SPINS / 2);
    expect(after.cpu.longestTask).toBeGreaterThan(BUSY / 2);
    expect(after.cpu.total).toBeLessThan(BUSY / 2);
  });

  it("carries a busy task's CPU time into the step it ran in, through the copy's and the keystroke and scroll frames' own measuring", async () => {
    const busyTask: BusyTask = await BusyTask.calibrateAsync(BUSY);
    const listener: (event: Event) => void = event => busyTask.runOnUntrusted(event);
    for (const type of DISPATCHED)
      document.addEventListener(type, listener, true);
    let measures: readonly StepMeasure[] = [];
    try {
      measures = await LargeFileRun.plainAsync(LINES);
    }
    finally {
      for (const type of DISPATCHED)
        document.removeEventListener(type, listener, true);
    }

    expect([...busyTask.spun].sort()).toEqual([...DISPATCHED]);
    expect(LargeFileRun.measureOf(measures, LargeFileRun.COPY).cpu.longestTask).toBeGreaterThan(BUSY / 2);
    expect(LargeFileRun.measureOf(measures, LargeFileRun.COPY).cpu.total).toBeGreaterThan(BUSY / 2);
    expect(LargeFileRun.measureOf(measures, LargeFileRun.KEYSTROKE_FRAME).cpu.longestTask).toBeGreaterThan(BUSY / 2);
    expect(LargeFileRun.measureOf(measures, LargeFileRun.SCROLL_FRAME).cpu.longestTask).toBeGreaterThan(BUSY / 2);
    expect(LargeFileRun.measureOf(measures, LargeFileRun.OPEN).cpu.longestTask).toBeLessThan(BUSY / 2);
  });
});
