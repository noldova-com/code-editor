/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import Config from "./config.ts";
import Script from "./script.ts";
import TestTimes from "./test-times.ts";

export class TestTiming extends Script {
  private static readonly README_PATH: string = "README.md";

  public override async runAsync(): Promise<void> {
    const limitFactor = TestTimes.readLimitFactor(process.env[TestTimes.LIMIT_FACTOR_VARIABLE]);
    for (const line of await TestTimes.checkAsync(Config.TEST_RESULTS_FILE, TestTiming.README_PATH, limitFactor))
      await this.writeLogAsync(line);
  }
}

const timing = new TestTiming();
await timing.runAsEntryPointAsync();
