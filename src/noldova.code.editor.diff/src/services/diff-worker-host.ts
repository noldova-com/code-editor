/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BackgroundJobRegistry, type IMessageScope, WorkerJobHost } from "@noldova/code.editor";

import { DefaultDiffAlgorithm } from "./default-diff-algorithm.js";
import { LineDiffJob } from "./line-diff-job.js";

export class DiffWorkerHost {
  public static serve(scope: IMessageScope): void {
    const jobs: BackgroundJobRegistry = new BackgroundJobRegistry();
    jobs.register(new LineDiffJob(new DefaultDiffAlgorithm()));
    new WorkerJobHost(jobs).listen(scope);
  }
}
