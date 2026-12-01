/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import fs from "node:fs/promises";

import "@noldova/context.core";

import CommandFailedException from "./command-failed.exception.ts";

export default class TestTimes {
  public static readonly LIMIT_FACTOR_VARIABLE: string = "NOLDOVA_TIMING_LIMIT_FACTOR";
  private static readonly FILE_BUDGET_MILLISECONDS: number = 1_000;
  private static readonly TEXT_ENCODING: BufferEncoding = "utf8";

  public static readLimitFactor(value: string | undefined): number {
    const factor = Number(value);
    if (!Number.isFinite(factor) || factor < 1)
      throw new CommandFailedException(TestTimes.limitFactorInvalid(value));

    return factor;
  }

  public static async checkAsync(resultsFiles: readonly string[], readmeFile: string, limitFactor: number): Promise<readonly string[]> {
    const missing: string | undefined = resultsFiles.find(t => !existsSync(t));
    if (!Object.isUndefined(missing))
      throw new CommandFailedException(TestTimes.resultsMissing(missing));

    const testing = await import("@noldova/context.testing");
    const runs: InstanceType<typeof testing.TestTimeRecord>[][] = [];
    for (const resultsFile of resultsFiles)
      runs.push(testing.TestTimeRecord.parseAll(await fs.readFile(resultsFile, TestTimes.TEXT_ENCODING)));
    const listed = testing.TestTimingCheck.readListed(await fs.readFile(readmeFile, TestTimes.TEXT_ENCODING));
    const timings = new testing.TestTimingCheck(TestTimes.FILE_BUDGET_MILLISECONDS, limitFactor - 1, listed).judge(runs);
    const lines = [...timings.filter(t => t.isOver || t.isListed).map(t => t.format()), testing.TestTimingCheck.formatSummary(timings, resultsFiles.length)];
    if (timings.some(t => t.isOver))
      throw new CommandFailedException(lines.join("\n"));

    return lines;
  }

  private static limitFactorInvalid(value: string | undefined): string {
    return `${TestTimes.LIMIT_FACTOR_VARIABLE} is ${Object.isUndefined(value) ? "not set" : `"${value}"`}, not a number of at least 1; the timing check fails a file only over that many times its budget, and CI sets it to 2.`;
  }

  private static resultsMissing(resultsFile: string): string {
    return `${resultsFile} is missing; the timing run that records it didn't finish.`;
  }
}
