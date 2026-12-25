/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { afterAll, describe, it } from "vitest";

import { LargeFileRun } from "../fixtures/large-file-run.fixture.ts";
import type { StepMeasure } from "../fixtures/step-measure.fixture.ts";
import { PerfReport } from "./perf-report.fixture.ts";

const LINES: number = 10_000_000;
const MANY_EDITS_LINES: number = 100_000;
const TIMEOUT: number = 1_800_000;

function record(lines: string, measures: readonly StepMeasure[]): void {
  for (const measure of measures) {
    PerfReport.record(`${lines}, ${measure.name}`, measure.milliseconds);
    PerfReport.record(`${lines}, ${measure.name}, longest task`, measure.longestTask);
    PerfReport.record(`${lines}, ${measure.name}, ${measure.isOverFrames ? "on the CPU over all its frames" : "on the CPU"}`, measure.cpu.total);
    PerfReport.record(`${lines}, ${measure.name}, most CPU time in a task`, measure.cpu.longestTask);
  }
}

describe("Code editor on a 10,000,000-line document", () => {
  afterAll(() => PerfReport.saveAsync("large-file"));

  it("measures each step's time and longest task plain", async () => {
    record("10,000,000 lines", await LargeFileRun.plainAsync(LINES));
  }, TIMEOUT);

  it("measures each step's time and longest task highlighted", async () => {
    record("10,000,000 lines", await LargeFileRun.highlightedAsync(LINES));
  }, TIMEOUT);

  it("measures deleting nearly every line, its undo and the typing after it", async () => {
    record("10,000,000 lines", await LargeFileRun.deleteAsync(LINES));
  }, TIMEOUT);

  it("measures each step's time and longest task with wrapped lines", async () => {
    record("10,000,000 lines", await LargeFileRun.wrappedAsync(LINES));
  }, TIMEOUT);

  it("measures the steps that edit many places of a 100,000-line document at once", async () => {
    record("100,000 lines", await LargeFileRun.manyEditsAsync(MANY_EDITS_LINES));
  }, TIMEOUT);
});
