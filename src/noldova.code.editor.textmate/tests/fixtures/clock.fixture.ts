/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Stands in for the page's clock: each read moves the time on by the step, so a test sets how fast time passes, or stops it with a step of 0.
export class ClockFake implements Pick<Performance, "now"> {
  public step: number = 0;
  private time: number = 0;

  public now(): number {
    this.time += this.step;

    return this.time;
  }
}
