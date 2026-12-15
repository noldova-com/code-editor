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
import { TraceEvent } from "../fixtures/trace-event.fixture.ts";

const BUSY: number = 120;
const SPIN: number = 50;
const SPINS: number = 3;
const LINES: number = 2000;
const DISPATCHED: readonly string[] = ["copy", "keydown", "scroll"];
const TASK: string = "ThreadControllerImpl::RunTask";

describe("StepTrace", () => {
  it("counts a split task once from its begin to its end", () => {
    const cpu: TraceCpu = StepTrace.cpuOf([
      new TraceEvent("nol-step-start", "R", 1000, null, null, 1, 2),
      new TraceEvent(TASK, "B", 2000, null, null, 1, 2),
      new TraceEvent(TASK, "E", 5000, null, null, 1, 2),
      new TraceEvent("nol-step-stop", "R", 6000, null, null, 1, 2),
      new TraceEvent("nol-step-trace", "R", 8000, null, null, 1, 2)
    ]);

    expect(cpu.longestTask).toBe(3);
    expect(cpu.total).toBe(3);
  });

  it("leaves out a split task with no end when it began after the timed wait", () => {
    const cpu: TraceCpu = StepTrace.cpuOf([
      new TraceEvent("nol-step-start", "R", 1000, null, null, 1, 2),
      new TraceEvent(TASK, "X", 2000, 2000, 3000, 1, 2),
      new TraceEvent("nol-step-stop", "R", 6000, null, null, 1, 2),
      new TraceEvent(TASK, "B", 7000, null, null, 1, 2),
      new TraceEvent("nol-step-trace", "R", 8000, null, null, 1, 2)
    ]);

    expect(cpu.longestTask).toBe(2);
    expect(cpu.total).toBe(2);
  });

  it("uses the split task's own thread clock across nested events and a stop mark", () => {
    const cpu: TraceCpu = StepTrace.cpuOf([
      new TraceEvent(TASK, "B", 1000, null, null, 1, 2, 300),
      new TraceEvent("nol-step-start", "R", 2000, null, null, 1, 2),
      new TraceEvent("nested", "B", 2500, null, null, 1, 2),
      new TraceEvent("", "E", 3000, null, null, 1, 2),
      new TraceEvent(TASK, "E", 3500, null, null, 1, 3),
      new TraceEvent(TASK, "E", 4000, null, null, 2, 2),
      new TraceEvent("nol-step-stop", "R", 4500, null, null, 1, 2),
      new TraceEvent("", "E", 5000, null, null, 1, 2, 1800),
      new TraceEvent(TASK, "B", 6000, null, null, 1, 2),
      new TraceEvent("nol-step-trace", "R", 7000, null, null, 1, 2),
      new TraceEvent(TASK, "E", 9000, null, null, 1, 2)
    ]);

    expect(cpu.longestTask).toBe(3);
    expect(cpu.total).toBe(1.5);
  });

  it("rejects an unfinished split task that could hide work in the timed wait", () => {
    const events: readonly TraceEvent[] = [
      new TraceEvent("nol-step-start", "R", 1000, null, null, 1, 2),
      new TraceEvent(TASK, "B", 2000, null, null, 1, 2),
      new TraceEvent("nol-step-stop", "R", 3000, null, null, 1, 2),
      new TraceEvent("nol-step-trace", "R", 4000, null, null, 1, 2)
    ];

    expect(() => StepTrace.cpuOf(events)).toThrow("has no end in the trace");
  });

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
