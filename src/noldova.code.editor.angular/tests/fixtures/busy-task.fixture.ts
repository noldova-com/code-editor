/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { StepTrace } from "./step-trace.fixture.ts";

export class BusyTask {
  private static readonly CALIBRATION_MILLISECONDS: number = 10;
  private static readonly CALIBRATION_RUNS: number = 3;
  private static readonly FIRST_ROUNDS: number = 100_000;
  private static readonly MOST_ROUNDS: number = 2 ** 27;
  private static readonly MODULUS: number = 1_000_003;

  public readonly spun: Set<string> = new Set<string>();
  private readonly rounds: number;
  private sum: number = 0;

  private constructor(rounds: number) {
    this.rounds = rounds;
  }

  public static async calibrateAsync(milliseconds: number): Promise<BusyTask> {
    let rounds: number = BusyTask.FIRST_ROUNDS;
    let fastest: number = await BusyTask.fastestCpuAsync(rounds);
    while (fastest < BusyTask.CALIBRATION_MILLISECONDS) {
      rounds *= 2;
      if (rounds > BusyTask.MOST_ROUNDS)
        throw new Error(`The trace read ${fastest} ms of CPU time for ${rounds / 2} rounds of work, so the work can't be sized by it.`);
      fastest = await BusyTask.fastestCpuAsync(rounds);
    }

    return new BusyTask(Math.ceil(rounds * milliseconds / fastest));
  }

  public run(): void {
    this.sum = (this.sum + BusyTask.work(this.rounds)) % BusyTask.MODULUS;
  }

  public runOnUntrusted(event: Event): void {
    if (event.isTrusted)
      return;
    this.spun.add(event.type);
    this.run();
  }

  public runInTaskAsync(): Promise<void> {
    return BusyTask.inTaskAsync(() => this.run());
  }

  private static async fastestCpuAsync(rounds: number): Promise<number> {
    let fastest: number = Number.POSITIVE_INFINITY;
    for (let run: number = 0; run < BusyTask.CALIBRATION_RUNS; run += 1) {
      const trace: StepTrace = await StepTrace.startAsync();
      trace.markStart();
      await BusyTask.inTaskAsync(() => BusyTask.work(rounds));
      trace.markStop();
      fastest = Math.min(fastest, (await trace.endAsync()).longestTask);
    }

    return fastest;
  }

  private static inTaskAsync(work: () => void): Promise<void> {
    const done: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    setTimeout(() => {
      work();
      done.resolve();
    });

    return done.promise;
  }

  private static work(rounds: number): number {
    let value: number = 1;
    for (let round: number = 0; round < rounds; round += 1)
      value = (value * 31 + round) % BusyTask.MODULUS;

    return value;
  }
}
