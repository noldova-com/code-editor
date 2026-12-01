/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it } from "vitest";

import { StepTrace } from "../fixtures/step-trace.fixture.ts";
import type { TraceCpu } from "../fixtures/trace-cpu.fixture.ts";

const BUSY: number = 120;

describe("StepTrace", () => {
  it("measures the CPU time of the page's busiest main-thread task and of all its tasks", async () => {
    const idle: StepTrace = await StepTrace.startAsync();
    const quiet: TraceCpu = await idle.endAsync();
    const trace: StepTrace = await StepTrace.startAsync();
    let spins: number = 0;
    await new Promise<void>(resolve => setTimeout(() => {
      const end: number = performance.now() + BUSY;
      while (performance.now() < end)
        spins += 1;
      resolve();
    }));
    const busy: TraceCpu = await trace.endAsync();

    expect(spins).toBeGreaterThan(0);
    expect([quiet.longestTask, quiet.total].every(t => t < BUSY / 2)).toBe(true);
    expect(busy.longestTask).toBeGreaterThan(BUSY / 2);
    expect(busy.total).toBeGreaterThanOrEqual(busy.longestTask);
  });
});
