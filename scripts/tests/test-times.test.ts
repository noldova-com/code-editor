/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { ScriptRunner } from "./fixtures/script-runner.fixture.js";
import { TimingCase } from "./fixtures/timing-case.fixture.js";
import { TimingCheck } from "./fixtures/timing-check.fixture.js";

@TestClass
export class TestTimesTests {
  private static readonly CASE_END: string = "-- end of case --";
  private static readonly DIRECTORY_PREFIX: string = "noldova-test-times-";
  private static readonly DRIVER: string = `
    const [scriptsUrl, mode, ...arguments_] = process.argv.slice(1);
    const { default: CommandFailedException } = await import(new URL("command-failed.exception.ts", scriptsUrl).href);
    const { default: TestTimes } = await import(new URL("test-times.ts", scriptsUrl).href);
    const attempt = async action => {
      try {
        console.log(String(await action()));
      }
      catch (exception) {
        if (!(exception instanceof CommandFailedException))
          throw exception;
        console.log("failed: " + exception.message);
      }
    };
    if (mode === "factors")
      for (const value of JSON.parse(arguments_[0]))
        await attempt(() => TestTimes.readLimitFactor(value ?? undefined));
    else
      for (const check of JSON.parse(arguments_[0])) {
        await attempt(async () => (await TestTimes.checkAsync(check.resultsFiles, check.readmeFile, check.limitFactor)).join("\\n"));
        console.log("${TestTimesTests.CASE_END}");
      }
  `;
  private static readonly README_FILE_NAME: string = "README.md";
  private static readonly README: string = "# Checks\n\nTest files slower than the timing check's budget:\n\n| File | Time | Why |\n|---|---|---|\n| `pkg/slow.test.js` | 2500 ms | It reads a large file. |\n";
  private static readonly REMOVAL_RETRIES: number = 5;
  private static readonly RESULTS_FILE_NAME: string = "test-results.json";

  @TestMethod
  public async readsTheLimitFactorAsANumberOfAtLeastOneAsync(): Promise<void> {
    const output = await ScriptRunner.runAsync(TestTimesTests.DRIVER, ScriptRunner.SCRIPTS_FOLDER, ["factors", JSON.stringify(["2", "1", "1.5", null, "", "x", "0.5", "Infinity"])]);

    const reason = "not a number of at least 1; the timing check fails a file only over that many times its budget, and CI sets it to 2.";
    Assert.areEqual(["2", "1", "1.5", `failed: NOLDOVA_TIMING_LIMIT_FACTOR is not set, ${reason}`, `failed: NOLDOVA_TIMING_LIMIT_FACTOR is "", ${reason}`,
      `failed: NOLDOVA_TIMING_LIMIT_FACTOR is "x", ${reason}`, `failed: NOLDOVA_TIMING_LIMIT_FACTOR is "0.5", ${reason}`, `failed: NOLDOVA_TIMING_LIMIT_FACTOR is "Infinity", ${reason}`].join("\n"), output);
  }

  @TestMethod
  public async passesAFileWithinTheFactorTimesItsBudgetOrItsListedTimeAndFailsOneOverItAsync(): Promise<void> {
    const records = [TestTimesTests.record("fast.test.js", 1_200), TestTimesTests.record("fast.test.js", 700), TestTimesTests.record("slow.test.js", 4_900)];
    const overRecords = [...records, TestTimesTests.record("fast.test.js", 200)];

    const [within, over, overWithAWiderFactor] = await TestTimesTests.checkAsync([new TimingCase([records], 2), new TimingCase([overRecords], 2), new TimingCase([overRecords], 3)]);

    Assert.areEqual("Within: pkg/slow.test.js, median 4900 ms, limit 5000 ms.\nTimed 2 test files over 1 runs; 0 over their limit, 0 listed but within the budget.", within);
    Assert.areEqual("failed: Over: pkg/fast.test.js, median 2100 ms, limit 2000 ms.\nWithin: pkg/slow.test.js, median 4900 ms, limit 5000 ms.\nTimed 2 test files over 1 runs; 1 over their limit, 0 listed but within the budget.", over);
    Assert.areEqual("Within: pkg/slow.test.js, median 4900 ms, limit 7500 ms.\nTimed 2 test files over 1 runs; 0 over their limit, 0 listed but within the budget.", overWithAWiderFactor);
  }

  @TestMethod
  public async judgesEachFileByItsMedianOverTheRunsSoOneSlowRunDoesNotFailItAsync(): Promise<void> {
    const run = (fastMilliseconds: number): object[] => [TestTimesTests.record("fast.test.js", fastMilliseconds), TestTimesTests.record("slow.test.js", 4_000)];

    const [oneSlowRun, twoSlowRuns] = await TestTimesTests.checkAsync([new TimingCase([run(300), run(2_500), run(400)], 2), new TimingCase([run(300), run(2_500), run(2_200)], 2)]);

    Assert.areEqual("Within: pkg/slow.test.js, median 4000 ms, limit 5000 ms.\nTimed 2 test files over 3 runs; 0 over their limit, 0 listed but within the budget.", oneSlowRun);
    Assert.areEqual("failed: Over: pkg/fast.test.js, median 2200 ms, limit 2000 ms.\nWithin: pkg/slow.test.js, median 4000 ms, limit 5000 ms.\nTimed 2 test files over 3 runs; 1 over their limit, 0 listed but within the budget.", twoSlowRuns);
  }

  @TestMethod
  public async refusesToJudgeWhenARunRecordedNoTimesAsync(): Promise<void> {
    await TestTimesTests.useFolderAsync(async directory => {
      const recorded = path.join(directory, `1-${TestTimesTests.RESULTS_FILE_NAME}`);
      await writeFile(recorded, JSON.stringify([TestTimesTests.record("fast.test.js", 100)]));
      const resultsFile = path.join(directory, `2-${TestTimesTests.RESULTS_FILE_NAME}`);
      const output = await ScriptRunner.runAsync(TestTimesTests.DRIVER, ScriptRunner.SCRIPTS_FOLDER, ["check", JSON.stringify([new TimingCheck([recorded, resultsFile], path.join(directory, TestTimesTests.README_FILE_NAME), 2)])]);

      Assert.areEqual(`failed: ${resultsFile} is missing; the timing run that records it didn't finish.\n${TestTimesTests.CASE_END}`, output);
    });
  }

  private static record(filePath: string, durationMilliseconds: number): object {
    return { packageName: "pkg", filePath, className: "Tests", methodName: "test", outcome: "Passed", durationMilliseconds };
  }

  private static async checkAsync(cases: readonly TimingCase[]): Promise<readonly string[]> {
    return await TestTimesTests.useFolderAsync(async directory => {
      const readmeFile = path.join(directory, TestTimesTests.README_FILE_NAME);
      await writeFile(readmeFile, TestTimesTests.README);
      const checks: TimingCheck[] = [];
      for (const timingCase of cases) {
        const resultsFiles: string[] = [];
        for (const records of timingCase.runs) {
          const resultsFile = path.join(directory, `${checks.length}-${resultsFiles.length}-${TestTimesTests.RESULTS_FILE_NAME}`);
          await writeFile(resultsFile, JSON.stringify(records));
          resultsFiles.push(resultsFile);
        }
        checks.push(new TimingCheck(resultsFiles, readmeFile, timingCase.limitFactor));
      }
      const output = await ScriptRunner.runAsync(TestTimesTests.DRIVER, ScriptRunner.SCRIPTS_FOLDER, ["check", JSON.stringify(checks)]);

      return output.split(`\n${TestTimesTests.CASE_END}`).map(t => t.trim()).filter(t => t.length > 0);
    });
  }

  private static async useFolderAsync<T>(useAsync: (directory: string) => Promise<T>): Promise<T> {
    const directory = await mkdtemp(path.join(tmpdir(), TestTimesTests.DIRECTORY_PREFIX));
    try {
      return await useAsync(directory);
    }
    finally {
      await rm(directory, { recursive: true, force: true, maxRetries: TestTimesTests.REMOVAL_RETRIES });
    }
  }
}
