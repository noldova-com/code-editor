/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import CommandFailedException from "./command-failed.exception.ts";
import SuiteScript from "./suite-script.ts";
import TestTimes from "./test-times.ts";

export class TestTiming extends SuiteScript {
  private static readonly BUDGETS_ARGUMENTS: readonly string[] = ["run", "budgets", "--silent"];
  private static readonly BUDGETS_FAILED: string = "The code editor's budgets failed.";
  private static readonly BUDGETS_FOLDER: string = "src/noldova.code.editor.angular";
  private static readonly CHECKING_BUDGETS: string = "Checking the code editor's budgets on a 1,000,000-line document...";
  private static readonly ENABLED_VALUE: string = "1";
  private static readonly README_PATH: string = "README.md";
  private static readonly RUNS: number = 3;
  private static readonly SKIP_TEST_DETAILS_VARIABLE: string = "CONTEXT_SKIP_TEST_DETAILS";
  private static readonly TIMING_FOLDER: string = "_build/timing";

  public override async runAsync(): Promise<void> {
    const limitFactor = TestTimes.readLimitFactor(process.env[TestTimes.LIMIT_FACTOR_VARIABLE]);
    const projects = await this.listTestProjectsAsync();
    for (const project of projects)
      await this.runStepAsync(TestTiming.compilingProject(project.projectName), async () => {
        await this.removeDirectoryAsync(project.buildDirectory);
        await this.executeTypeScriptCompilerAsync([TestTiming.TYPESCRIPT_PROJECT_OPTION, project.tsconfigPath]);
      });

    await this.removeDirectoryAsync(TestTiming.TIMING_FOLDER);
    await this.createDirectoryAsync(TestTiming.TIMING_FOLDER);
    const resultsFiles: string[] = [];
    for (let run = 1; run <= TestTiming.RUNS; run++) {
      const resultsFile = `${TestTiming.TIMING_FOLDER}/run-${run}.json`;
      const environment: Record<string, string> = {};
      environment[TestTiming.FILTERS_VARIABLE] = JSON.stringify([]);
      environment[TestTiming.SKIP_TEST_DETAILS_VARIABLE] = TestTiming.ENABLED_VALUE;
      environment[TestTiming.RESULTS_FILE_VARIABLE] = resultsFile;
      await this.writeLogAsync(TestTiming.startingRun(run));
      try {
        await this.runSuiteAsync(projects, environment);
      }
      catch (exception) {
        if (!(exception instanceof CommandFailedException))
          throw exception;

        await this.writeLogAsync(exception.message);
        await this.writeLogAsync(TestTiming.runFailed(run));
        process.exitCode = 1;
        return;
      }

      resultsFiles.push(resultsFile);
    }

    await this.writeLogAsync(TestTiming.CHECKING_BUDGETS);
    try {
      await this.executeNPMCommandAsync(TestTiming.BUDGETS_ARGUMENTS, TestTiming.BUDGETS_FOLDER);
    }
    catch (exception) {
      if (!(exception instanceof CommandFailedException))
        throw exception;

      await this.writeLogAsync(exception.message);
      await this.writeLogAsync(TestTiming.BUDGETS_FAILED);
      process.exitCode = 1;
    }

    for (const line of await TestTimes.checkAsync(resultsFiles, TestTiming.README_PATH, limitFactor))
      await this.writeLogAsync(line);
  }

  private static compilingProject(projectName: string): string {
    return `Compiling "${projectName}"...`;
  }

  private static startingRun(run: number): string {
    return `Timing run ${run} of ${TestTiming.RUNS}...`;
  }

  private static runFailed(run: number): string {
    return `Timing run ${run} failed; the timing check judges only a passing suite.`;
  }
}

const timing = new TestTiming();
await timing.runAsEntryPointAsync();
