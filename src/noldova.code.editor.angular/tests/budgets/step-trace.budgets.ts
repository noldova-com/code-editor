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
import { StepTrace } from "../fixtures/step-trace.fixture.ts";
import type { TraceCpu } from "../fixtures/trace-cpu.fixture.ts";

const BUSY: number = 120;
const SPIN: number = 50;
const SPINS: number = 3;
const LINES: number = 2000;
const DISPATCHED: readonly string[] = ["copy", "keydown", "scroll"];

function spinFor(milliseconds: number): number {
  const end: number = performance.now() + milliseconds;
  let spins: number = 0;
  while (performance.now() < end)
    spins += 1;

  return spins;
}

function spin(spun: Set<string>, event: Event): void {
  if (event.isTrusted)
    return;
  spun.add(event.type);
  if (spinFor(BUSY) === 0)
    throw new Error("The busy task did not spin.");
}

async function spinTasksAsync(): Promise<number> {
  let spins: number = 0;
  for (let task: number = 0; task < SPINS; task++)
    spins += await new Promise<number>(resolve => setTimeout(() => resolve(spinFor(SPIN))));

  return spins;
}

function cpuOf(measures: readonly StepMeasure[], name: string): TraceCpu | undefined {
  return measures.find(t => t.name === name)?.cpu;
}

describe("StepTrace", () => {
  it("measures the CPU time of the page's busiest main-thread task and the total of its tasks in the timed wait", async () => {
    const idle: StepTrace = await StepTrace.startAsync();
    idle.markStart();
    idle.markStop();
    const quiet: TraceCpu = await idle.endAsync();
    const trace: StepTrace = await StepTrace.startAsync();
    trace.markStart();
    const spins: number = await spinTasksAsync();
    trace.markStop();
    const busy: TraceCpu = await trace.endAsync();

    expect(spins).toBeGreaterThan(0);
    expect([quiet.longestTask, quiet.total].every(t => t < SPIN / 2)).toBe(true);
    expect(busy.longestTask).toBeGreaterThan(SPIN / 2);
    expect(busy.longestTask).toBeLessThan(SPIN * SPINS / 2);
    expect(busy.total).toBeGreaterThan(SPIN * SPINS / 2);
  });

  it("totals a step's CPU time over its timed wait through LargeFileRun, and leaves out a busy frame after it", async () => {
    let spins: number = 0;
    const tasks: StepMeasure = await LargeFileRun.measureAsync("three busy tasks", async () => {
      spins += await spinTasksAsync();
    });
    const after: StepMeasure = await LargeFileRun.measureAsync("a busy frame after the step", () => {
      requestAnimationFrame(() => {
        spins += spinFor(BUSY);
      });

      return Promise.resolve();
    });

    expect(spins).toBeGreaterThan(0);
    expect(tasks.cpu.longestTask).toBeLessThan(SPIN * SPINS / 2);
    expect(tasks.cpu.total).toBeGreaterThan(SPIN * SPINS / 2);
    expect(after.cpu.longestTask).toBeGreaterThan(BUSY / 2);
    expect(after.cpu.total).toBeLessThan(BUSY / 2);
  });

  it("carries a busy task's CPU time into the step it ran in, through the copy's and the keystroke and scroll frames' own measuring", async () => {
    const spun: Set<string> = new Set<string>();
    const listener: (event: Event) => void = event => spin(spun, event);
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

    expect([...spun].sort()).toEqual([...DISPATCHED]);
    expect(cpuOf(measures, LargeFileRun.COPY)?.longestTask).toBeGreaterThan(BUSY / 2);
    expect(cpuOf(measures, LargeFileRun.COPY)?.total).toBeGreaterThan(BUSY / 2);
    expect(cpuOf(measures, LargeFileRun.KEYSTROKE_FRAME)?.longestTask).toBeGreaterThan(BUSY / 2);
    expect(cpuOf(measures, LargeFileRun.SCROLL_FRAME)?.longestTask).toBeGreaterThan(BUSY / 2);
    expect(cpuOf(measures, LargeFileRun.OPEN)?.longestTask).toBeLessThan(BUSY / 2);
  });
});
