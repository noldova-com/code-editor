/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ChunkedList } from "@noldova/context.collections";
import { InvalidOperationException } from "@noldova/context.exceptions";

import { LineSplit } from "@noldova/code.editor";
import { LineChunk } from "@noldova/code.editor/models/text/line-chunk.js";

// Counts what a change does, so that a test can tell its growth without a clock.
export class ChangeWork {
  public chunkReads: number = 0;
  public chunkCopies: number = 0;
  public linesCopied: number = 0;
  public textSplits: number = 0;
  public listPasses: number = 0;

  public static of(work: () => void): ChangeWork {
    const counted: ChangeWork = new ChangeWork();
    const lineCount: PropertyDescriptor | undefined = Object.getOwnPropertyDescriptor(LineChunk.prototype, "lineCount");
    const readLineCount: (() => number) | undefined = lineCount?.get;
    if (Object.isUndefined(lineCount) || Object.isUndefined(readLineCount))
      throw new InvalidOperationException("LineChunk has no lineCount getter to count.");
    const replace: LineChunk["replace"] = LineChunk.prototype.replace;
    const ofLines: typeof LineChunk.ofLines = LineChunk.ofLines;
    const of: typeof LineSplit.of = LineSplit.of;
    const insertRange: ChunkedList<null>["insertRange"] = ChunkedList.prototype.insertRange;
    const removeRange: ChunkedList<null>["removeRange"] = ChunkedList.prototype.removeRange;
    const filter: typeof Array.prototype.filter = Array.prototype.filter;
    Object.defineProperty(LineChunk.prototype, "lineCount", {
      ...lineCount,
      get(this: LineChunk): number {
        counted.chunkReads++;

        return readLineCount.call(this);
      }
    });
    LineChunk.prototype.replace = function (this: LineChunk, ...replacing: Parameters<LineChunk["replace"]>): readonly LineChunk[] {
      counted.chunkCopies++;

      return replace.apply(this, replacing);
    };
    LineChunk.ofLines = (...copying: Parameters<typeof LineChunk.ofLines>): LineChunk => {
      counted.linesCopied += copying[0].length;

      return ofLines.apply(LineChunk, copying);
    };
    LineSplit.of = (...splitting: Parameters<typeof LineSplit.of>): LineSplit => {
      counted.textSplits++;

      return of.apply(LineSplit, splitting);
    };
    ChunkedList.prototype.insertRange = function (this: ChunkedList<null>, ...inserting: Parameters<typeof insertRange>): void {
      counted.listPasses++;
      insertRange.apply(this, inserting);
    };
    ChunkedList.prototype.removeRange = function (this: ChunkedList<null>, ...removing: Parameters<typeof removeRange>): void {
      counted.listPasses++;
      removeRange.apply(this, removing);
    };
    Array.prototype.filter = function (this: unknown[], ...filtering: Parameters<typeof filter>): unknown[] {
      counted.listPasses++;

      return filter.apply(this, filtering);
    };
    try {
      work();
    }
    finally {
      Object.defineProperty(LineChunk.prototype, "lineCount", lineCount);
      LineChunk.prototype.replace = replace;
      LineChunk.ofLines = ofLines;
      LineSplit.of = of;
      ChunkedList.prototype.insertRange = insertRange;
      ChunkedList.prototype.removeRange = removeRange;
      Array.prototype.filter = filter;
    }

    return counted;
  }
}
