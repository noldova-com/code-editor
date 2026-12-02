/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class BusyTask {
  private static readonly CALIBRATION_MILLISECONDS: number = 10;
  private static readonly CALIBRATION_RUNS: number = 5;
  private static readonly FIRST_ROUNDS: number = 1000;
  private static readonly MODULUS: number = 1_000_003;

  public readonly spun: Set<string> = new Set<string>();
  private readonly rounds: number;
  private sum: number = 0;

  private constructor(rounds: number) {
    this.rounds = rounds;
  }

  public get total(): number {
    return this.sum;
  }

  public static calibrate(milliseconds: number): BusyTask {
    let rounds: number = BusyTask.FIRST_ROUNDS;
    while (BusyTask.timeOf(rounds) < BusyTask.CALIBRATION_MILLISECONDS)
      rounds *= 2;
    let fastest: number = Number.POSITIVE_INFINITY;
    for (let run: number = 0; run < BusyTask.CALIBRATION_RUNS; run += 1)
      fastest = Math.min(fastest, BusyTask.timeOf(rounds));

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
    const done: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    setTimeout(() => {
      this.run();
      done.resolve();
    });

    return done.promise;
  }

  private static timeOf(rounds: number): number {
    const start: number = performance.now();
    BusyTask.work(rounds);

    return performance.now() - start;
  }

  private static work(rounds: number): number {
    let value: number = 1;
    for (let round: number = 0; round < rounds; round += 1)
      value = (value * 31 + round) % BusyTask.MODULUS;

    return value;
  }
}
