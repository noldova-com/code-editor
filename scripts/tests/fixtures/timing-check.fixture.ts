/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TimingCheck {
  public readonly resultsFiles: readonly string[];
  public readonly readmeFile: string;
  public readonly limitFactor: number;

  public constructor(resultsFiles: readonly string[], readmeFile: string, limitFactor: number) {
    this.resultsFiles = resultsFiles;
    this.readmeFile = readmeFile;
    this.limitFactor = limitFactor;
  }
}
