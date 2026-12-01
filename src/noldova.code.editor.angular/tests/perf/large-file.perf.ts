/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextMateTokenizer } from "@noldova/code.editor.textmate";
import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";
import { afterAll, describe, it } from "vitest";

import { LargeFileRun } from "../fixtures/large-file-run.fixture.ts";
import type { StepMeasure } from "../fixtures/step-measure.fixture.ts";
import { PerfReport } from "./perf-report.fixture.ts";

const LINES: number = 10_000_000;
const TIMEOUT: number = 1_800_000;

function record(measures: readonly StepMeasure[]): void {
  for (const measure of measures) {
    PerfReport.record(`10,000,000 lines, ${measure.name}`, measure.milliseconds);
    PerfReport.record(`10,000,000 lines, ${measure.name}, longest task`, measure.longestTask);
    PerfReport.record(`10,000,000 lines, ${measure.name}, ${measure.isOverFrames ? "on the CPU over all its frames" : "on the CPU"}`, measure.cpu.total);
    PerfReport.record(`10,000,000 lines, ${measure.name}, most CPU time in a task`, measure.cpu.longestTask);
  }
}

describe("Code editor on a 10,000,000-line document", () => {
  afterAll(() => PerfReport.saveAsync("large-file"));

  it("measures each step's time and longest task plain", async () => {
    record(await LargeFileRun.plainAsync(LINES));
  }, TIMEOUT);

  it("measures each step's time and longest task highlighted", async () => {
    using tokenizer = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), createJavaScriptRegexEngine());
    record(await LargeFileRun.highlightedAsync(LINES, tokenizer));
  }, TIMEOUT);
});
