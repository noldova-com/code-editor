/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import CommandFailedException from "./command-failed.exception.ts";

export default class FilteredRun {
  public static readonly NOTHING_MATCHED: string = "No test or Angular spec matched the filters.";

  public static ranSpecs(results: string, file: string): number {
    let value: unknown;
    try {
      value = JSON.parse(results);
    }
    catch {
      throw new CommandFailedException(FilteredRun.notResults(file));
    }

    if (!Object.isPlainObject(value) || !("numPassedTests" in value) || !("numFailedTests" in value) || !Object.isNumber(value.numPassedTests) || !Object.isNumber(value.numFailedTests))
      throw new CommandFailedException(FilteredRun.notResults(file));

    return value.numPassedTests + value.numFailedTests;
  }

  public static failure(testsFailure: string | undefined, testsSelectedNone: boolean, ranSpecs: number): string | undefined {
    if (Object.isUndefined(testsFailure) || (testsSelectedNone && ranSpecs > 0))
      return undefined;

    return testsSelectedNone ? FilteredRun.NOTHING_MATCHED : testsFailure;
  }

  private static notResults(file: string): string {
    return `${file} doesn't hold the Angular specs' results.`;
  }
}
