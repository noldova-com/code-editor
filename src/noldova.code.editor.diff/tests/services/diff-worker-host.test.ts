/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestClass, TestMethod } from "@noldova/context.testing";

import { WorkerJobAnswer, type WorkerJobResponse } from "@noldova/code.editor";
import { DefaultDiffAlgorithm, DiffWorkerHost, LineChangeCodec, LineDiffInput, LineDiffJob } from "@noldova/code.editor.diff";

import { Expect } from "../support/expect.js";

@TestClass
export class DiffWorkerHostTests {
  private static readonly MESSAGE: "message" = "message";

  @TestMethod
  public async answersTheDefaultAlgorithmsLineDiffJobOnTheScopeItServes(): Promise<void> {
    const channel: MessageChannel = new MessageChannel();
    DiffWorkerHost.serve(channel.port1);
    channel.port1.start();
    const answered: Promise<MessageEvent<WorkerJobResponse<Int32Array>>> = new Promise<MessageEvent<WorkerJobResponse<Int32Array>>>(resolve =>
      channel.port2.addEventListener(DiffWorkerHostTests.MESSAGE, resolve, { once: true }));
    channel.port2.start();

    channel.port2.postMessage({ id: 3, name: new LineDiffJob(new DefaultDiffAlgorithm()).name, input: new LineDiffInput(["a", "b"], ["a", "c"]) });
    const response: WorkerJobResponse<Int32Array> = (await answered).data;
    channel.port1.close();
    channel.port2.close();

    Expect.same([3, WorkerJobAnswer.Output], [response.id, response.answer]);
    const changes: readonly number[][] = response.answer === WorkerJobAnswer.Output
      ? LineChangeCodec.decode(response.output).select(t => [t.originalStart, t.originalEnd, t.modifiedStart, t.modifiedEnd]).toArray()
      : [];
    Expect.same([[1, 2, 1, 2]], changes);
  }
}
