/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IBackgroundJob, type IBackgroundRunner, SlicedRunner } from "@noldova/code.editor";

export class HeldRunner implements IBackgroundRunner {
  private readonly runner: SlicedRunner = new SlicedRunner();
  private readonly gate: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public release(): void {
    this.gate.resolve();
  }

  public async runAsync<TInput, TOutput>(job: IBackgroundJob<TInput, TOutput>, input: TInput): Promise<TOutput> {
    await this.gate.promise;

    return await this.runner.runAsync(job, input);
  }
}
