/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { TraceCpu } from "./trace-cpu.fixture.ts";

export class StepMeasure {
  public readonly name: string;
  public readonly milliseconds: number;
  public readonly longestTask: number;
  public readonly cpu: TraceCpu;
  public readonly isOverFrames: boolean;

  public constructor(name: string, milliseconds: number, longestTask: number, cpu: TraceCpu, isOverFrames: boolean = false) {
    this.name = name;
    this.milliseconds = milliseconds;
    this.longestTask = longestTask;
    this.cpu = cpu;
    this.isOverFrames = isOverFrames;
  }

  public get cpuWords(): string {
    return this.isOverFrames ? "on the CPU over all its frames" : "of it on the CPU";
  }

  // The one of a step's repeats with the middle CPU time in a task, so neither a collection of garbage nor the first run of its code decides.
  public static middleOf(measures: readonly StepMeasure[]): StepMeasure {
    const middle: StepMeasure | undefined = measures.toSorted((a, b) => a.cpu.longestTask - b.cpu.longestTask)[Math.floor(measures.length / 2)];
    if (Object.isUndefined(middle))
      throw new Error("The step was not measured.");

    return middle;
  }

  public format(): string {
    return `${this.name}: ${Math.round(this.milliseconds)} ms, ${Math.round(this.cpu.total)} ms ${this.cpuWords}, longest task ${Math.round(this.longestTask)} ms, `
      + `most CPU time in a task ${Math.round(this.cpu.longestTask)} ms`;
  }
}
