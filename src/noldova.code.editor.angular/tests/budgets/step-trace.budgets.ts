/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it, vi } from "vitest";
import { cdp } from "vitest/browser";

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
const TASK: string = "ThreadControllerImpl::RunTask";

describe("StepTrace", () => {
  it("lets the stop mark's task finish before ending a trace that may split its tasks", async () => {
    const trace: StepTrace = await StepTrace.startAsync();
    const sent = vi.spyOn(cdp(), "send");
    try {
      trace.markStart();
      trace.markStop();
      const ending: Promise<TraceCpu> = trace.endAsync();
      const duringStop: Promise<boolean> = new Promise(resolve => queueMicrotask(() => resolve(sent.mock.calls.some(t => t[0] === "Tracing.end"))));
      await ending;

      expect(await duringStop).toBe(false);
      expect(sent).toHaveBeenCalledWith("Tracing.end");
    }
    finally {
      sent.mockRestore();
    }
  });

  it("counts a split task once from its begin to its end", () => {
    const cpu: TraceCpu = StepTrace.readCpu({ value: [
      { name: "nol-step-start", ph: "R", ts: 1000, pid: 1, tid: 2 },
      { name: TASK, ph: "B", ts: 2000, pid: 1, tid: 2 },
      { name: TASK, ph: "E", ts: 5000, pid: 1, tid: 2 },
      { name: "nol-step-stop", ph: "R", ts: 6000, pid: 1, tid: 2 },
      { name: "nol-step-trace", ph: "R", ts: 8000, pid: 1, tid: 2 }
    ] });

    expect(cpu.longestTask).toBe(3);
    expect(cpu.total).toBe(3);
  });

  it("leaves out a split task with no end when it began after the timed wait", () => {
    const cpu: TraceCpu = StepTrace.readCpu({ value: [
      { name: "nol-step-start", ph: "R", ts: 1000, pid: 1, tid: 2 },
      { name: TASK, ph: "X", ts: 2000, tdur: 2000, dur: 3000, pid: 1, tid: 2 },
      { name: "nol-step-stop", ph: "R", ts: 6000, pid: 1, tid: 2 },
      { name: TASK, ph: "B", ts: 7000, pid: 1, tid: 2 },
      { name: "nol-step-trace", ph: "R", ts: 8000, pid: 1, tid: 2 }
    ] });

    expect(cpu.longestTask).toBe(2);
    expect(cpu.total).toBe(2);
  });

  it("uses the split task's own thread clock across nested events and a stop mark", () => {
    const cpu: TraceCpu = StepTrace.readCpu({ value: [
      { name: TASK, ph: "B", ts: 1000, pid: 1, tid: 2, tts: 300 },
      { name: "nol-step-start", ph: "R", ts: 2000, pid: 1, tid: 2 },
      { name: "nested", ph: "B", ts: 2500, pid: 1, tid: 2 },
      { ph: "E", ts: 3000, pid: 1, tid: 2 },
      { name: TASK, ph: "E", ts: 3500, pid: 1, tid: 3 },
      { name: TASK, ph: "E", ts: 4000, pid: 2, tid: 2 },
      { name: "nol-step-stop", ph: "R", ts: 4500, pid: 1, tid: 2 },
      { ph: "E", ts: 5000, pid: 1, tid: 2, tts: 1800 },
      { name: TASK, ph: "B", ts: 6000, pid: 1, tid: 2 },
      { name: "nol-step-trace", ph: "R", ts: 7000, pid: 1, tid: 2 },
      { name: TASK, ph: "E", ts: 9000, pid: 1, tid: 2 }
    ] });

    expect(cpu.longestTask).toBe(3);
    expect(cpu.total).toBe(1.5);
  });

  it("rejects an unfinished split task that could hide work in the timed wait", () => {
    const value: readonly Record<string, unknown>[] = [
      { name: "nol-step-start", ph: "R", ts: 1000, pid: 1, tid: 2 },
      { name: TASK, ph: "B", ts: 2000, pid: 1, tid: 2 },
      { name: "nol-step-stop", ph: "R", ts: 3000, pid: 1, tid: 2 },
      { name: "nol-step-trace", ph: "R", ts: 4000, pid: 1, tid: 2 }
    ];

    expect(() => StepTrace.readCpu({ value })).toThrow("has no end in the trace");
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
