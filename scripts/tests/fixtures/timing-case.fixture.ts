/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TimingCase {
  public readonly runs: readonly (readonly object[])[];
  public readonly limitFactor: number;

  public constructor(runs: readonly (readonly object[])[], limitFactor: number) {
    this.runs = runs;
    this.limitFactor = limitFactor;
  }
}
