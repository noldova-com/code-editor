/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ChunkedList } from "@noldova/context.collections";

import { LineSplit } from "@noldova/code.editor";
import { LineChunk } from "@noldova/code.editor/models/text/line-chunk.js";

// Counts what a change does, so that a test can tell its growth without a clock.
export class ChangeWork {
  public chunkReads: number = 0;
  public chunkCopies: number = 0;
  public textSplits: number = 0;
  public listPasses: number = 0;

  public static of(work: () => void): ChangeWork {
    const counted: ChangeWork = new ChangeWork();
    const lineCount: PropertyDescriptor = Object.getOwnPropertyDescriptor(LineChunk.prototype, "lineCount") ?? {};
    const replace: LineChunk["replace"] = LineChunk.prototype.replace;
    const of: typeof LineSplit.of = LineSplit.of;
    const insertRange: ChunkedList<null>["insertRange"] = ChunkedList.prototype.insertRange;
    const removeRange: ChunkedList<null>["removeRange"] = ChunkedList.prototype.removeRange;
    const filter: typeof Array.prototype.filter = Array.prototype.filter;
    Object.defineProperty(LineChunk.prototype, "lineCount", {
      ...lineCount,
      get(this: LineChunk): number {
        counted.chunkReads++;

        return lineCount.get?.call(this);
      }
    });
    LineChunk.prototype.replace = ChangeWork.counting(replace, () => counted.chunkCopies++);
    LineSplit.of = ChangeWork.counting(of, () => counted.textSplits++);
    ChunkedList.prototype.insertRange = ChangeWork.counting(insertRange, () => counted.listPasses++);
    ChunkedList.prototype.removeRange = ChangeWork.counting(removeRange, () => counted.listPasses++);
    Array.prototype.filter = ChangeWork.counting(filter, () => counted.listPasses++);
    try {
      work();
    }
    finally {
      Object.defineProperty(LineChunk.prototype, "lineCount", lineCount);
      LineChunk.prototype.replace = replace;
      LineSplit.of = of;
      ChunkedList.prototype.insertRange = insertRange;
      ChunkedList.prototype.removeRange = removeRange;
      Array.prototype.filter = filter;
    }

    return counted;
  }

  private static counting<T extends (...arguments_: never[]) => unknown>(method: T, count: () => void): T {
    return new Proxy(method, {
      apply(target: T, self: unknown, arguments_: unknown[]): unknown {
        count();

        return Reflect.apply(target, self, arguments_);
      }
    });
  }
}
