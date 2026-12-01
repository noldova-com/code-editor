/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { spawn } from "node:child_process";
import { cp, readdir, rm } from "node:fs/promises";
import path from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { chromium } from "playwright";

import { StaticSite } from "./fixtures/static-site.fixture.js";

@TestClass
export class DiffWorkerAppTests {
  private static readonly APP_FIXTURE: string = path.resolve("scripts/tests/fixtures/diff-worker-app");
  private static readonly APP_FOLDER: string = path.resolve("_build/diff-worker-app");
  private static readonly ANGULAR_CLI: string = path.resolve("node_modules/@angular/cli/bin/ng.js");
  private static readonly PLAYWRIGHT_CLI: string = path.resolve("node_modules/playwright/cli.js");
  private static readonly RESULT_SELECTOR: string = "body[data-result]";
  private static readonly RESULT_ATTRIBUTE: string = "data-result";
  private static readonly WORKER_FILE: RegExp = /^worker-[^/]*\.js$/u;
  private static readonly WARNING: string = "warning";
  private static readonly NO_COMPILE_CACHE: Readonly<Record<string, string>> = { NODE_DISABLE_COMPILE_CACHE: "1" };

  @TestMethod
  public async runsTheDiffInTheWorkerOfAnAppBuiltAsTheReadmeSays(): Promise<void> {
    await rm(DiffWorkerAppTests.APP_FOLDER, { recursive: true, force: true });
    await cp(DiffWorkerAppTests.APP_FIXTURE, DiffWorkerAppTests.APP_FOLDER, { recursive: true });
    await DiffWorkerAppTests.runAsync(DiffWorkerAppTests.ANGULAR_CLI, ["build"], DiffWorkerAppTests.APP_FOLDER);
    await DiffWorkerAppTests.runAsync(DiffWorkerAppTests.PLAYWRIGHT_CLI, ["install", "--only-shell", "chromium"], process.cwd());
    const site = path.join(DiffWorkerAppTests.APP_FOLDER, "dist", "browser");
    const workers = (await readdir(site)).filter(t => DiffWorkerAppTests.WORKER_FILE.test(t));

    await using served = await StaticSite.startAsync(site);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const warnings: string[] = [];
      page.on("console", message => {
        if (message.type() === DiffWorkerAppTests.WARNING)
          warnings.push(message.text());
      });
      await page.goto(served.origin);
      const result = await page.locator(DiffWorkerAppTests.RESULT_SELECTOR).getAttribute(DiffWorkerAppTests.RESULT_ATTRIBUTE);

      Assert.areEqual(1, workers.length, workers.join(", "));
      Assert.areEqual(JSON.stringify({ usesWorker: true, spans: [[1, 2, 1, 2]] }), result);
      Assert.isTrue(served.requested.includes(`/${workers[0] ?? String()}`), served.requested.join(", "));
      Assert.areEqual(String(), warnings.join("\n"));
    }
    finally {
      await browser.close();
    }
  }

  private static async runAsync(script: string, arguments_: readonly string[], folder: string): Promise<void> {
    const child = spawn(process.execPath, [script, ...arguments_], { cwd: folder, env: { ...process.env, ...DiffWorkerAppTests.NO_COMPILE_CACHE }, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.setEncoding("utf8").on("data", (t: string) => { output += t; });
    child.stderr.setEncoding("utf8").on("data", (t: string) => { output += t; });
    const exitCode = await new Promise<number | null>(resolve => child.once("close", resolve));
    Assert.areEqual<number | null>(0, exitCode, output);
  }
}
