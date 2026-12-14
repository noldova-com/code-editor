/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import { pathToFileURL } from "node:url";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { CommandContext } from "./fixtures/command-context.fixture.js";
import { ManualDelays } from "./fixtures/manual-delays.fixture.js";

interface IDelays {
  delayAsync(milliseconds: number, signal: AbortSignal): Promise<void>;
}

interface INodeDelaysModule {
  NodeDelays: new () => IDelays;
}

interface IRunningTests {
  started(context: CommandContext, name: string): void;
  ended(context: CommandContext, name: string): void;
}

interface IRunningTestsModule {
  RunningTests: new (delays: IDelays) => IRunningTests;
}

@TestClass
export class RunningTestsTests {
  private static readonly ANSWER_WAIT: number = 10_000;
  private static readonly ANSWERED: string = "its page answered, so the test waits on something that hasn't come";
  private static readonly LIMIT: number = 60_000;
  private static readonly NAME: string = "tests/diff-editor.component.spec.ts > DiffEditorComponent > scrolls the two sides together";
  private static readonly NAMED: string = `The test "${RunningTestsTests.NAME}" has run for 45 s and not ended.`;
  private static readonly NODE_DELAYS_URL: string = RunningTestsTests.urlOf("node-delays.ts");
  private static readonly OTHER: string = "tests/find-bar.component.spec.ts > FindBarComponent > opens";
  private static readonly REPORTED_AFTER: number = 45_000;
  private static readonly RUNNING_TESTS_URL: string = RunningTestsTests.urlOf("running-tests.ts");

  @TestMethod
  public async logsNothingForATestThatEndsInTimeAsync(): Promise<void> {
    const delays = new ManualDelays();
    const context = new CommandContext(() => Promise.resolve(true));
    const tests = await RunningTestsTests.createAsync(delays);

    tests.started(context, RunningTestsTests.NAME);
    await delays.advanceAsync(RunningTestsTests.REPORTED_AFTER - 1);
    tests.ended(context, RunningTestsTests.NAME);
    await delays.advanceAsync(RunningTestsTests.REPORTED_AFTER);

    Assert.areEqual(0, context.logger.logged.length);
    Assert.areEqual(0, context.page.asked.length);
  }

  @TestMethod
  public async namesATestThatHasNotEndedAndSaysItsPageAnsweredAsync(): Promise<void> {
    const delays = new ManualDelays();
    const context = new CommandContext(() => Promise.resolve(true));

    (await RunningTestsTests.createAsync(delays)).started(context, RunningTestsTests.NAME);
    await delays.advanceAsync(RunningTestsTests.REPORTED_AFTER);

    Assert.areEqual(RunningTestsTests.lineOf(RunningTestsTests.ANSWERED), context.logger.logged.join("\n"));
    Assert.areEqual("true", context.page.asked.join("\n"));
  }

  @TestMethod
  public async saysThePageIsBusyOrFrozenBeforeTheTestsOwnLimitAsync(): Promise<void> {
    const delays = new ManualDelays();
    const context = new CommandContext(() => Promise.withResolvers<unknown>().promise);

    (await RunningTestsTests.createAsync(delays)).started(context, RunningTestsTests.NAME);
    await delays.advanceAsync(RunningTestsTests.REPORTED_AFTER);
    await delays.advanceAsync(RunningTestsTests.ANSWER_WAIT - 1);
    Assert.areEqual(RunningTestsTests.NAMED, context.logger.logged.join("\n"));
    await delays.advanceAsync(1);

    Assert.areEqual(RunningTestsTests.lineOf("its page didn't answer within 10 s, so the page's main thread is busy or frozen"), context.logger.logged.join("\n"));
    Assert.isTrue(RunningTestsTests.REPORTED_AFTER + RunningTestsTests.ANSWER_WAIT < RunningTestsTests.LIMIT);
  }

  @TestMethod
  public async saysTheRunHasLostThePageWhenAskingItFailsAsync(): Promise<void> {
    for (const reason of [new Error("Target page has been closed"), "Target page has been closed"]) {
      const delays = new ManualDelays();
      const context = new CommandContext(() => Promise.reject(reason));

      (await RunningTestsTests.createAsync(delays)).started(context, RunningTestsTests.NAME);
      await delays.advanceAsync(RunningTestsTests.REPORTED_AFTER);

      Assert.areEqual(RunningTestsTests.lineOf("asking its page failed, so the run has lost the page: Target page has been closed"), context.logger.logged.join("\n"));
    }
  }

  @TestMethod
  public async saysATestThatEndedWhileItsPageWasAskedIsNotStuckWhateverThePageAnsweredAsync(): Promise<void> {
    for (const isPageLost of [true, false]) {
      const delays = new ManualDelays();
      const answer = Promise.withResolvers<unknown>();
      const context = new CommandContext(() => answer.promise);
      const tests = await RunningTestsTests.createAsync(delays);

      tests.started(context, RunningTestsTests.NAME);
      await delays.advanceAsync(RunningTestsTests.REPORTED_AFTER);
      tests.ended(context, RunningTestsTests.NAME);
      if (isPageLost)
        answer.reject(new Error("Target page has been closed"));
      else
        answer.resolve(true);
      await delays.advanceAsync(0);

      Assert.areEqual(`${RunningTestsTests.NAMED}\nThe test "${RunningTestsTests.NAME}" ended while its page was asked, so it's slow, not stuck.`,
        context.logger.logged.join("\n"));
    }
  }

  @TestMethod
  public async countsATestStartedAgainFromItsNewStartAsync(): Promise<void> {
    const delays = new ManualDelays();
    const context = new CommandContext(() => Promise.resolve(true));
    const tests = await RunningTestsTests.createAsync(delays);

    tests.started(context, RunningTestsTests.NAME);
    await delays.advanceAsync(RunningTestsTests.REPORTED_AFTER - 1);
    tests.started(context, RunningTestsTests.NAME);
    await delays.advanceAsync(RunningTestsTests.REPORTED_AFTER - 1);
    Assert.areEqual(0, context.logger.logged.length);
    await delays.advanceAsync(1);

    Assert.areEqual(RunningTestsTests.lineOf(RunningTestsTests.ANSWERED), context.logger.logged.join("\n"));
  }

  @TestMethod
  public async followsTestsOfDifferentFilesApartAsync(): Promise<void> {
    const delays = new ManualDelays();
    const context = new CommandContext(() => Promise.resolve(true));
    const tests = await RunningTestsTests.createAsync(delays);

    tests.started(context, RunningTestsTests.NAME);
    tests.started(context, RunningTestsTests.OTHER);
    tests.ended(context, RunningTestsTests.OTHER);
    await delays.advanceAsync(RunningTestsTests.REPORTED_AFTER);

    Assert.areEqual(RunningTestsTests.lineOf(RunningTestsTests.ANSWERED), context.logger.logged.join("\n"));
  }

  @TestMethod
  public async waitsItsTimeOrUntilItsSignalAbortsAsync(): Promise<void> {
    const module: INodeDelaysModule = await import(RunningTestsTests.NODE_DELAYS_URL);
    const delays = new module.NodeDelays();
    const stop = new AbortController();

    const passed = await delays.delayAsync(1, stop.signal).then(() => "passed", () => "aborted");
    const waiting = delays.delayAsync(RunningTestsTests.LIMIT, stop.signal).then(() => "passed", () => "aborted");
    stop.abort();

    Assert.areEqual("passed, aborted", [passed, await waiting].join(", "));
  }

  private static async createAsync(delays: ManualDelays): Promise<IRunningTests> {
    const module: IRunningTestsModule = await import(RunningTestsTests.RUNNING_TESTS_URL);

    return new module.RunningTests(delays);
  }

  private static lineOf(answer: string): string {
    return `${RunningTestsTests.NAMED}\nThe test "${RunningTestsTests.NAME}" is still running: ${answer}.`;
  }

  private static urlOf(file: string): string {
    return pathToFileURL(path.resolve("src", "noldova.code.editor.angular", "scripts", file)).href;
  }
}
