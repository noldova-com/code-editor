/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setImmediate } from "node:timers/promises";

import { PendingDelay } from "./pending-delay.fixture.js";

export class ManualDelays {
  private readonly pending: Set<PendingDelay> = new Set<PendingDelay>();
  private now: number = 0;

  public delayAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    const done = Promise.withResolvers<void>();
    const delay = new PendingDelay(this.now + milliseconds, () => done.resolve());
    this.pending.add(delay);
    signal.addEventListener("abort", () => {
      this.pending.delete(delay);
      done.reject(signal.reason);
    }, { once: true });

    return done.promise;
  }

  public async advanceAsync(milliseconds: number): Promise<void> {
    this.now += milliseconds;
    for (const delay of [...this.pending].filter(t => t.until <= this.now)) {
      this.pending.delete(delay);
      delay.resolve();
    }
    await setImmediate();
    await setImmediate();
  }
}
