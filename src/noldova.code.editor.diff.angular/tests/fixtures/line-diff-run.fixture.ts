/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IBackgroundRunner } from "@noldova/code.editor";
import { DefaultDiffAlgorithm, LineChangeCodec, LineDiffInput, LineDiffJob } from "@noldova/code.editor.diff";

// Runs the default algorithm's line diff of "a b" against "a c" on a runner.
export class LineDiffRun {
  // The changed line spans the run finds: the second line, on both sides.
  public static readonly changed: readonly (readonly number[])[] = [[1, 2, 1, 2]];

  // The run's changed line spans, as original start and end, then modified start and end.
  public static async spansAsync(runner: IBackgroundRunner): Promise<number[][]> {
    const output: Int32Array = await runner.runAsync(new LineDiffJob(new DefaultDiffAlgorithm()), new LineDiffInput(["a", "b"], ["a", "c"]));
    return LineChangeCodec.decode(output).select(t => [t.originalStart, t.originalEnd, t.modifiedStart, t.modifiedEnd]).toArray();
  }
}
