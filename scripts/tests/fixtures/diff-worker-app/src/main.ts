/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { createApplication } from "@angular/platform-browser";
import { WorkerRunner } from "@noldova/code.editor.angular";
import { DefaultDiffAlgorithm, LineChangeCodec, LineDiffInput, LineDiffJob } from "@noldova/code.editor.diff";
import { DiffWorker } from "@noldova/code.editor.diff.angular";

// An app set up as the diff view's README says, which runs one line diff and writes what ran it into the page.
class DiffWorkerCheck {
  public static async runAsync(): Promise<void> {
    const application = await createApplication({ providers: [DiffWorker.provide(() => new Worker(new URL("./diff.worker", import.meta.url), { type: "module" }))] });
    const runner = application.injector.get(DiffWorker).runner;
    const output = await runner.runAsync(new LineDiffJob(new DefaultDiffAlgorithm()), new LineDiffInput(["a", "b"], ["a", "c"]));
    const spans = LineChangeCodec.decode(output).select(t => [t.originalStart, t.originalEnd, t.modifiedStart, t.modifiedEnd]).toArray();
    document.body.dataset["result"] = JSON.stringify({ usesWorker: runner instanceof WorkerRunner && runner.usesWorker, spans });
  }
}

void DiffWorkerCheck.runAsync();
