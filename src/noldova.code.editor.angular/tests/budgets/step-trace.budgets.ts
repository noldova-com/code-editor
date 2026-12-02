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

const BUSY: number = 120;
const LINES: number = 2000;
const DISPATCHED: readonly string[] = ["copy", "keydown", "scroll"];

describe("StepTrace", () => {
  it("measures the CPU time of the page's busiest main-thread task", async () => {
    const busyTask: BusyTask = await BusyTask.calibrateAsync(BUSY);
    const idle: StepTrace = await StepTrace.startAsync();
    const quiet: number = await idle.endAsync();
    const trace: StepTrace = await StepTrace.startAsync();
    await busyTask.runInTaskAsync();
    const busy: number = await trace.endAsync();

    expect(quiet).toBeLessThan(BUSY / 2);
    expect(busy).toBeGreaterThan(BUSY / 2);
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
    expect(LargeFileRun.measureOf(measures, LargeFileRun.COPY).longestTaskCpu).toBeGreaterThan(BUSY / 2);
    expect(LargeFileRun.measureOf(measures, LargeFileRun.KEYSTROKE_FRAME).longestTaskCpu).toBeGreaterThan(BUSY / 2);
    expect(LargeFileRun.measureOf(measures, LargeFileRun.SCROLL_FRAME).longestTaskCpu).toBeGreaterThan(BUSY / 2);
    expect(LargeFileRun.measureOf(measures, LargeFileRun.OPEN).longestTaskCpu).toBeLessThan(BUSY / 2);
  });
});
