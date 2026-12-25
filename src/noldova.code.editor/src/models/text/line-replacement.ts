/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LineChunk } from "./line-chunk.js";

export class LineReplacement {
  public readonly start: number;
  public readonly deleteCount: number;
  public readonly lines: readonly LineChunk[];

  public constructor(start: number, deleteCount: number, lines: readonly LineChunk[]) {
    this.start = start;
    this.deleteCount = deleteCount;
    this.lines = lines;
  }

  public get end(): number {
    return this.start + this.deleteCount;
  }
}
