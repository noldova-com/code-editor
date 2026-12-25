/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IBackgroundJob, type IBackgroundRunner, SlicedRunner } from "@noldova/code.editor";

export class HeldRunner implements IBackgroundRunner {
  private readonly runner: IBackgroundRunner;
  private gate: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public constructor(runner: IBackgroundRunner = new SlicedRunner()) {
    this.runner = runner;
  }

  // Keeps back the output of every run started from now on, until the release.
  public hold(): void {
    this.gate = Promise.withResolvers<void>();
  }

  public release(): void {
    this.gate.resolve();
  }

  public async runAsync<TInput, TOutput>(job: IBackgroundJob<TInput, TOutput>, input: TInput): Promise<TOutput> {
    const released: Promise<void> = this.gate.promise;
    const output: TOutput = await this.runner.runAsync(job, input);
    await released;

    return output;
  }
}
