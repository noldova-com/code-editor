/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { inject } from "vitest";

declare module "vitest" {
  export interface ProvidedContext {
    timingLimitFactor: number;
  }
}

export class TimingLimit {
  public static get factor(): number {
    const factor: number = inject("timingLimitFactor");
    if (!Number.isFinite(factor) || factor < 1)
      throw new Error(`NOLDOVA_TIMING_LIMIT_FACTOR gives ${factor}, not a number of at least 1.`);

    return factor;
  }
}
