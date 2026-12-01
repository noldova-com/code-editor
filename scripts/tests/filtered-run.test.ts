/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { FilteredRunCase } from "./fixtures/filtered-run-case.fixture.js";
import { ScriptRunner } from "./fixtures/script-runner.fixture.js";

@TestClass
export class FilteredRunTests {
  // Answers each case of one FilteredRun method in a single Node process, since a process for each case kept the file near its time budget.
  private static readonly DRIVER: string = `
    const [scriptsUrl, method, cases] = process.argv.slice(1);
    const { default: CommandFailedException } = await import(new URL("command-failed.exception.ts", scriptsUrl).href);
    const { default: FilteredRun } = await import(new URL("filtered-run.ts", scriptsUrl).href);
    const outputs = JSON.parse(cases).map(arguments_ => {
      try {
        return String(FilteredRun[method](...arguments_.map(t => t ?? undefined)));
      }
      catch (exception) {
        if (!(exception instanceof CommandFailedException))
          throw exception;
        return exception.message;
      }
    });
    console.log(JSON.stringify(outputs));
  `;
  private static readonly FAILURE: string = "failure";
  private static readonly NOTE: string = "note";
  private static readonly RAN_SPECS: string = "ranSpecs";
  private static readonly RESULTS_FILE: string = "results.json";

  @TestMethod
  public async notesASpecOnlyRunAfterTheCoreRunnersOwnLineThatNoTestMatchedAsync(): Promise<void> {
    await FilteredRunTests.expectAsync(FilteredRunTests.NOTE, [
      new FilteredRunCase([true, 3], "No core, merge model or scripts test matched the filters, but 3 Angular specs ran, so the run doesn't fail for it."),
      new FilteredRunCase([true, 1], "No core, merge model or scripts test matched the filters, but 1 Angular spec ran, so the run doesn't fail for it."),
      new FilteredRunCase([true, 0], "undefined"),
      new FilteredRunCase([false, 3], "undefined")
    ]);
  }

  @TestMethod
  public async countsTheSpecsThatPassedOrFailedButNotThoseSkippedAsync(): Promise<void> {
    await FilteredRunTests.expectAsync(FilteredRunTests.RAN_SPECS, [
      new FilteredRunCase([JSON.stringify({ numTotalTests: 100, numPassedTests: 3, numFailedTests: 1, numPendingTests: 96 }), FilteredRunTests.RESULTS_FILE], "4")
    ]);
  }

  @TestMethod
  public async refusesAResultsFileThatHoldsNoCountsOfSpecsAsync(): Promise<void> {
    const refused: string = "results.json doesn't hold the Angular specs' results.";
    await FilteredRunTests.expectAsync(FilteredRunTests.RAN_SPECS, [
      new FilteredRunCase(["not json", FilteredRunTests.RESULTS_FILE], refused),
      new FilteredRunCase(["[3, 1]", FilteredRunTests.RESULTS_FILE], refused),
      new FilteredRunCase(["{\"numPassedTests\": \"3\", \"numFailedTests\": 1}", FilteredRunTests.RESULTS_FILE], refused),
      new FilteredRunCase(["{\"numPassedTests\": 3}", FilteredRunTests.RESULTS_FILE], refused)
    ]);
  }

  @TestMethod
  public async failsOnAFailedTestOrWhenNothingMatchedButNotWhenOnlyAngularSpecsMatchedAsync(): Promise<void> {
    await FilteredRunTests.expectAsync(FilteredRunTests.FAILURE, [
      new FilteredRunCase([null, false, 0], "undefined"),
      new FilteredRunCase(["2 tests failed.", true, 5], "undefined"),
      new FilteredRunCase(["No test matched.", true, 0], "No test or Angular spec matched the filters."),
      new FilteredRunCase(["2 tests failed.", false, 5], "2 tests failed.")
    ]);
  }

  private static async expectAsync(method: string, cases: readonly FilteredRunCase[]): Promise<void> {
    const output = await ScriptRunner.runAsync(FilteredRunTests.DRIVER, ScriptRunner.SCRIPTS_FOLDER, [method, JSON.stringify(cases.map(t => t.arguments))]);

    Assert.areEqual(JSON.stringify(cases.map(t => t.expected)), output);
  }
}
