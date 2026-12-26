/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

@TestClass
export class TestHangGuardTests {
  @TestMethod
  public async checksTheGuardWithNodeTimersAsync(): Promise<void> {
    const child = spawn(process.execPath, ["--test", "src/noldova.code.editor.angular/scripts/tests/test-hang-guard.test.ts"]);
    let output = "";
    for (const stream of [child.stdout, child.stderr])
      stream.setEncoding("utf8").on("data", (text: string) => { output += text; });
    await once(child, "close");

    Assert.areEqual<number | null>(0, child.exitCode, output);
  }
}
