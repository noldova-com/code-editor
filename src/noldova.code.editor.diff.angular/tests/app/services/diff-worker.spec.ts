/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { PLATFORM_ID } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { SlicedRunner } from "@noldova/code.editor";
import { WorkerRunner } from "@noldova/code.editor.angular";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DiffWorker } from "../../../src/app/services/diff-worker.ts";
import { Resources } from "../../../src/resources.ts";
import { LineDiffRun } from "../../fixtures/line-diff-run.fixture.ts";

describe("DiffWorker", () => {
  afterEach(() => vi.restoreAllMocks());

  it("runs the diff on the provided worker, starting it once for the app, and ends the worker with the app", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const start = vi.fn(() => new Worker(new URL("../../../src/app/workers/diff.worker.ts", import.meta.url), { type: "module" }));
    TestBed.configureTestingModule({ providers: [DiffWorker.provide(start)] });
    const runner = TestBed.inject(DiffWorker).runner;

    const spans: number[][] = await LineDiffRun.spansAsync(runner);

    expect([runner instanceof WorkerRunner, runner instanceof WorkerRunner && runner.usesWorker, TestBed.inject(DiffWorker).runner === runner]).toEqual([true, true, true]);
    expect([spans, start.mock.calls.length, warn.mock.calls.map(t => t[0])]).toEqual([LineDiffRun.changed, 1, []]);
    TestBed.resetTestingModule();
    expect(runner instanceof WorkerRunner && runner.usesWorker).toBe(false);
  });

  it("runs the diff on the page and says so once when the provided worker fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const script: string = URL.createObjectURL(new Blob(["throw new Error(\"The worker broke.\");"], { type: "text/javascript" }));
    TestBed.configureTestingModule({ providers: [DiffWorker.provide(() => new Worker(script))] });
    const runner = TestBed.inject(DiffWorker).runner;

    const first: number[][] = await LineDiffRun.spansAsync(runner);
    const second: number[][] = await LineDiffRun.spansAsync(runner);
    URL.revokeObjectURL(script);

    expect([first, second, runner instanceof WorkerRunner && runner.usesWorker]).toEqual([LineDiffRun.changed, LineDiffRun.changed, false]);
    expect(warn.mock.calls.map(t => t[0])).toEqual([Resources.workerFailedWarning]);
  });

  it("runs the diff on the page and says so once when no worker is provided", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const runner = TestBed.inject(DiffWorker).runner;

    const spans: number[][] = await LineDiffRun.spansAsync(TestBed.inject(DiffWorker).runner);

    expect([runner instanceof SlicedRunner, spans, warn.mock.calls.map(t => t[0])]).toEqual([true, LineDiffRun.changed, [Resources.workerMissingWarning]]);
  });

  it("runs the diff on the calling thread on the server, starting no worker and saying nothing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const start = vi.fn(() => new Worker(new URL("../../../src/app/workers/diff.worker.ts", import.meta.url), { type: "module" }));
    TestBed.configureTestingModule({ providers: [DiffWorker.provide(start), { provide: PLATFORM_ID, useValue: "server" }] });
    const runner = TestBed.inject(DiffWorker).runner;

    const spans: number[][] = await LineDiffRun.spansAsync(runner);

    expect([runner instanceof SlicedRunner, spans, start.mock.calls.length, warn.mock.calls.map(t => t[0])]).toEqual([true, LineDiffRun.changed, 0, []]);
  });

  it("starts the package's own worker with create, which runs the diff where the package's source is built, saying nothing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    using runner = DiffWorker.create();

    const spans: number[][] = await LineDiffRun.spansAsync(runner);

    expect([spans, runner.usesWorker, warn.mock.calls.map(t => t[0])]).toEqual([LineDiffRun.changed, true, []]);
  });
});
