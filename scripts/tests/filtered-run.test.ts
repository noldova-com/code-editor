/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";

import { ScriptRunner } from "./fixtures/script-runner.fixture.js";

@TestClass
export class FilteredRunTests {
  private static readonly RAN_SPECS_DRIVER: string = `
    const [scriptsUrl, results] = process.argv.slice(1);
    const { default: CommandFailedException } = await import(new URL("command-failed.exception.ts", scriptsUrl).href);
    try {
      const { default: FilteredRun } = await import(new URL("filtered-run.ts", scriptsUrl).href);
      console.log(FilteredRun.ranSpecs(results, "results.json"));
    }
    catch (exception) {
      if (!(exception instanceof CommandFailedException))
        throw exception;
      console.log(exception.message);
    }
  `;
  private static readonly FAILURE_DRIVER: string = `
    const [scriptsUrl, testsFailure, testsSelectedNone, ranSpecs] = process.argv.slice(1);
    const { default: FilteredRun } = await import(new URL("filtered-run.ts", scriptsUrl).href);
    console.log(String(FilteredRun.failure(testsFailure === "" ? undefined : testsFailure, testsSelectedNone === "true", Number(ranSpecs))));
  `;

  @TestMethod
  public async countsTheSpecsThatPassedOrFailedButNotThoseSkippedAsync(): Promise<void> {
    const output = await ScriptRunner.runAsync(FilteredRunTests.RAN_SPECS_DRIVER, ScriptRunner.SCRIPTS_FOLDER,
      [JSON.stringify({ numTotalTests: 100, numPassedTests: 3, numFailedTests: 1, numPendingTests: 96 })]);

    Assert.areEqual("4", output);
  }

  @TestData("not json")
  @TestData("[3, 1]")
  @TestData("{\"numPassedTests\": \"3\", \"numFailedTests\": 1}")
  @TestData("{\"numPassedTests\": 3}")
  @TestMethod
  public async refusesAResultsFileThatHoldsNoCountsOfSpecsAsync(results: string): Promise<void> {
    const output = await ScriptRunner.runAsync(FilteredRunTests.RAN_SPECS_DRIVER, ScriptRunner.SCRIPTS_FOLDER, [results]);

    Assert.areEqual("results.json doesn't hold the Angular specs' results.", output);
  }

  @TestData("", "false", "0", "undefined")
  @TestData("2 tests failed.", "true", "5", "undefined")
  @TestData("No test matched.", "true", "0", "No test or Angular spec matched the filters.")
  @TestData("2 tests failed.", "false", "5", "2 tests failed.")
  @TestMethod
  public async failsOnAFailedTestOrWhenNothingMatchedButNotWhenOnlyAngularSpecsMatchedAsync(testsFailure: string, testsSelectedNone: string, ranSpecs: string, expected: string): Promise<void> {
    const output = await ScriptRunner.runAsync(FilteredRunTests.FAILURE_DRIVER, ScriptRunner.SCRIPTS_FOLDER, [testsFailure, testsSelectedNone, ranSpecs]);

    Assert.areEqual(expected, output);
  }
}
