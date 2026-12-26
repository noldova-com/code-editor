/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { TestClass, TestMethod } from "@noldova/context.testing";

@TestClass
export class TestHangGuardTests {
  @TestMethod
  public async checksTheGuardWithNodeTimersAsync(): Promise<void> {
    await promisify(execFile)(process.execPath, ["--test", "src/noldova.code.editor.angular/scripts/tests/test-hang-guard.test.ts"]);
  }
}
