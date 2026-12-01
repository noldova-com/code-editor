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

const BUSY: number = 120;
const LINES: number = 2000;
const DISPATCHED: readonly string[] = ["copy", "keydown", "scroll"];

function spin(spun: Set<string>, event: Event): void {
  if (event.isTrusted)
    return;
  spun.add(event.type);
  const end: number = performance.now() + BUSY;
  let spins: number = 0;
  while (performance.now() < end)
    spins += 1;
  if (spins === 0)
    throw new Error("The busy task did not spin.");
}

function cpuOf(measures: readonly StepMeasure[], name: string): number | undefined {
  return measures.find(t => t.name === name)?.longestTaskCpu;
}

describe("StepTrace", () => {
  it("measures the CPU time of the page's busiest main-thread task", async () => {
    const idle: StepTrace = await StepTrace.startAsync();
    const quiet: number = await idle.endAsync();
    const trace: StepTrace = await StepTrace.startAsync();
    let spins: number = 0;
    await new Promise<void>(resolve => setTimeout(() => {
      const end: number = performance.now() + BUSY;
      while (performance.now() < end)
        spins += 1;
      resolve();
    }));
    const busy: number = await trace.endAsync();

    expect(spins).toBeGreaterThan(0);
    expect(quiet).toBeLessThan(BUSY / 2);
    expect(busy).toBeGreaterThan(BUSY / 2);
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
    expect(cpuOf(measures, LargeFileRun.COPY)).toBeGreaterThan(BUSY / 2);
    expect(cpuOf(measures, LargeFileRun.KEYSTROKE_FRAME)).toBeGreaterThan(BUSY / 2);
    expect(cpuOf(measures, LargeFileRun.SCROLL_FRAME)).toBeGreaterThan(BUSY / 2);
    expect(cpuOf(measures, LargeFileRun.OPEN)).toBeLessThan(BUSY / 2);
  });
});
