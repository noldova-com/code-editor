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
  public readonly longestTaskCpu: number;

  public constructor(name: string, milliseconds: number, longestTask: number, longestTaskCpu: number) {
    this.name = name;
    this.milliseconds = milliseconds;
    this.longestTask = longestTask;
    this.longestTaskCpu = longestTaskCpu;
  }

  public format(): string {
    return `${this.name}: ${Math.round(this.milliseconds)} ms, longest task ${Math.round(this.longestTask)} ms, most CPU time in a task ${Math.round(this.longestTaskCpu)} ms`;
  }
}
