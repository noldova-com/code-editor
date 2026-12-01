/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StepMeasure {
  public readonly name: string;
  public readonly milliseconds: number;
  public readonly longestTask: number;

  public constructor(name: string, milliseconds: number, longestTask: number) {
    this.name = name;
    this.milliseconds = milliseconds;
    this.longestTask = longestTask;
  }

  public format(): string {
    return `${this.name}: ${Math.round(this.milliseconds)} ms, longest task ${Math.round(this.longestTask)} ms`;
  }
}
