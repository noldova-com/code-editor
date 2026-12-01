/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { basename, join } from "node:path";

import CommandFailedException from "./command-failed.exception.ts";
import Config from "./config.ts";
import FilteredRun from "./filtered-run.ts";
import SuiteScript from "./suite-script.ts";

export class Test extends SuiteScript {
  private static readonly ANGULAR_RESULTS_FILE_NAME: string = "angular-results.json";
  private static readonly ANGULAR_SPECS_FOLDERS: readonly string[] = ["src/noldova.code.editor.angular", "src/noldova.code.editor.diff.angular", "src/noldova.code.editor.merge.angular"];
  private static readonly ARGUMENTS_SEPARATOR: string = "--";
  private static readonly BLANK_LINE: string = "";
  private static readonly COVERAGE_INCOMPLETE: string = "Production coverage is incomplete.";
  private static readonly COVERAGE_VARIABLE: string = "NODE_V8_COVERAGE";
  private static readonly ENABLED_VALUE: string = "1";
  private static readonly FILTER_OPTION: string = "--filter";
  private static readonly FILTER_SEPARATOR: string = "|";
  private static readonly FILTERED_COVERAGE_SKIPPED: string = "Coverage gate skipped for a filtered run.";
  private static readonly JSON_REPORTER_OPTIONS: readonly string[] = ["--reporters=default", "--reporters=json"];
  private static readonly NO_COVERAGE_OPTION: string = "--no-coverage";
  private static readonly NODE_MODULES_DIRECTORY_NAME: string = "node_modules";
  private static readonly OPTION_PREFIX: string = "--";
  private static readonly OUTPUT_FILE_OPTION: string = "--output-file";
  private static readonly RESULTS_FILE_PATH: string = `${Config.BUILD_FOLDER}/test-results.json`;
  private static readonly SLOWEST_TEST_COUNT: number = 10;
  private static readonly SKIP_COVERAGE_DETAILS_OPTION: string = "--skip-coverage-details";
  private static readonly SKIP_TEST_DETAILS_OPTION: string = "--skip-test-details";
  private static readonly SKIP_TEST_DETAILS_VARIABLE: string = "CONTEXT_SKIP_TEST_DETAILS";
  private static readonly TEST_COMMAND: string = "test";

  public override async runAsync(): Promise<void> {
    const knownFlags = [Test.SKIP_TEST_DETAILS_OPTION, Test.SKIP_COVERAGE_DETAILS_OPTION];
    const flags = new Set<string>();
    const filters: string[] = [];

    for (const argument of process.argv.slice(2)) {
      if (!argument.startsWith(Test.OPTION_PREFIX)) {
        filters.push(argument);
        continue;
      }

      if (!knownFlags.includes(argument)) {
        await this.writeLogAsync(Test.unknownOption(argument, knownFlags));
        process.exitCode = 1;
        return;
      }

      flags.add(argument);
    }

    const projects = await this.listTestProjectsAsync();
    for (const project of projects)
      await this.runStepAsync(Test.compilingProject(project.projectName), async () => {
        await this.removeDirectoryAsync(project.buildDirectory);
        await this.executeTypeScriptCompilerAsync([Test.TYPESCRIPT_PROJECT_OPTION, project.tsconfigPath]);
      });

    await this.writeLogAsync(Test.BLANK_LINE);

    const environment: Record<string, string> = {};
    environment[Test.FILTERS_VARIABLE] = JSON.stringify(filters);
    environment[Test.RESULTS_FILE_VARIABLE] = Test.RESULTS_FILE_PATH;
    await this.removeDirectoryAsync(Test.RESULTS_FILE_PATH);

    if (flags.has(Test.SKIP_TEST_DETAILS_OPTION))
      environment[Test.SKIP_TEST_DETAILS_VARIABLE] = Test.ENABLED_VALUE;

    if (filters.length === 0) {
      await this.removeDirectoryAsync(Config.COVERAGE_FOLDER);
      await this.createDirectoryAsync(Config.COVERAGE_FOLDER);
      environment[Test.COVERAGE_VARIABLE] = Config.COVERAGE_FOLDER;
    }

    let testsFailure: string | undefined;
    try {
      await this.runSuiteAsync(projects, environment);
    }
    catch (exception) {
      if (!(exception instanceof CommandFailedException))
        throw exception;

      testsFailure = exception.message;
    }

    const ranTests: number | undefined = await this.writeSlowestTestsAsync();

    if (filters.length > 0) {
      await this.writeLogAsync(Test.FILTERED_COVERAGE_SKIPPED);
      const ranSpecs: number = await this.runFilteredAngularSpecsAsync(filters);
      const note: string | undefined = FilteredRun.note(ranTests === 0, ranSpecs);
      if (!Object.isUndefined(note))
        await this.writeLogAsync(note);
      const failure: string | undefined = FilteredRun.failure(testsFailure, ranTests === 0, ranSpecs);
      if (!Object.isUndefined(failure)) {
        await this.writeLogAsync(failure);
        process.exitCode = 1;
      }
      return;
    }

    if (!Object.isUndefined(testsFailure)) {
      await this.writeLogAsync(testsFailure);
      process.exitCode = 1;
    }

    const testing = await import("@noldova/context.testing");
    const coverageProjects = Config.PACKAGES_INFO.filter(t => projects.some(u => u.name === t.name)).map(t => new testing.CoverageProject(
      t.name,
      join(Test.NODE_MODULES_DIRECTORY_NAME, t.packageName),
      join(Test.SOURCE_DIRECTORY_NAME, t.path, Test.SOURCE_DIRECTORY_NAME)));
    let coverage: InstanceType<typeof testing.CoverageResult>;
    try {
      coverage = await new testing.CoverageAnalyzer().analyzeAsync(Config.COVERAGE_FOLDER, coverageProjects);
    }
    catch (exception) {
      if (!(exception instanceof testing.TestingException))
        throw exception;

      await this.writeLogAsync(exception.message);
      process.exitCode = 1;
      return;
    }

    await this.writeLogAsync(Test.BLANK_LINE);
    for (const line of new testing.CoverageReportWriter().formatLines(coverage, flags.has(Test.SKIP_COVERAGE_DETAILS_OPTION)))
      await this.writeLogAsync(line);

    if (!coverage.isComplete) {
      await this.writeLogAsync(Test.COVERAGE_INCOMPLETE);
      process.exitCode = 1;
    }

    await this.writeLogAsync(Test.BLANK_LINE);
    await this.runAngularSpecsAsync([]);
  }

  private async runAngularSpecsAsync(options: readonly string[]): Promise<void> {
    for (const folder of Test.ANGULAR_SPECS_FOLDERS)
      await this.runStepAsync(Test.runningSpecs(folder), async () => {
        await this.executeNPMCommandAsync([Test.TEST_COMMAND, Test.ARGUMENTS_SEPARATOR, ...options], folder);
      });
  }

  private async runFilteredAngularSpecsAsync(filters: readonly string[]): Promise<number> {
    let ran: number = 0;
    for (const folder of Test.ANGULAR_SPECS_FOLDERS) {
      const resultsFile: string = join(process.cwd(), Config.BUILD_FOLDER, `${basename(folder)}.${Test.ANGULAR_RESULTS_FILE_NAME}`);
      await this.removeDirectoryAsync(resultsFile);
      await this.runStepAsync(Test.runningSpecs(folder), async () => {
        await this.executeNPMCommandAsync([Test.TEST_COMMAND, Test.ARGUMENTS_SEPARATOR, Test.NO_COVERAGE_OPTION, ...Test.JSON_REPORTER_OPTIONS,
          `${Test.OUTPUT_FILE_OPTION}=${resultsFile}`, Test.FILTER_OPTION, filters.join(Test.FILTER_SEPARATOR)], folder);
      });
      ran += FilteredRun.ranSpecs(await this.readFileAsync(resultsFile), resultsFile);
    }

    return ran;
  }

  private async writeSlowestTestsAsync(): Promise<number | undefined> {
    if (!await this.pathExistsAsync(Test.RESULTS_FILE_PATH))
      return undefined;

    const testing = await import("@noldova/context.testing");
    const records = testing.TestTimeRecord.parseAll(await this.readFileAsync(Test.RESULTS_FILE_PATH));
    await this.writeLogAsync(Test.BLANK_LINE);
    for (const line of testing.TestTimeRecord.formatSlowest(records, Test.SLOWEST_TEST_COUNT))
      await this.writeLogAsync(line);

    return records.length;
  }

  private static compilingProject(projectName: string): string {
    return `Compiling "${projectName}"...`;
  }

  private static runningSpecs(folder: string): string {
    return `Running the Angular specs in "${folder}"...`;
  }

  private static unknownOption(option: string, knownOptions: readonly string[]): string {
    return `Unknown option "${option}". Known options: ${knownOptions.join(", ")}.`;
  }
}

const test = new Test();
await test.runAsEntryPointAsync();
