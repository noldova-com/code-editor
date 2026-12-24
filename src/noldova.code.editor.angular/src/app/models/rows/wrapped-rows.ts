/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "@noldova/code.editor";
import { BinarySearchService } from "@noldova/context.collections";

import type { LayoutRow } from "./layout-row.ts";
import { WrapChunk } from "./wrap-chunk.ts";

export class WrappedRows {
  public readonly chunks: readonly WrapChunk[];
  private readonly firsts: readonly number[];
  private readonly tops: readonly number[];

  public constructor(chunks: readonly WrapChunk[]) {
    const firsts: number[] = [];
    const tops: number[] = [];
    let line: number = 0;
    let row: number = 0;
    for (const chunk of chunks) {
      firsts.push(line);
      tops.push(row);
      line += chunk.lineCount;
      row += chunk.lineCount + chunk.extra;
    }
    this.chunks = chunks;
    this.firsts = firsts;
    this.tops = tops;
  }

  public chunkOf(line: number): number {
    return BinarySearchService.floorIndex(this.firsts, line);
  }

  public firstOf(chunk: number): number {
    return Required.at(this.firsts, chunk);
  }

  public startsOf(line: number): readonly number[] {
    const at: number = this.chunkOf(line);

    return Required.at(this.chunks, at).startsOf(line - this.firstOf(at));
  }

  public rowOf(line: number): number {
    const at: number = this.chunkOf(line);

    return line + Required.at(this.tops, at) - this.firstOf(at) + Required.at(this.chunks, at).extraBefore(line - this.firstOf(at));
  }

  public rowAt(row: number): LayoutRow {
    const at: number = BinarySearchService.floorIndex(this.tops, row);

    return Required.at(this.chunks, at).rowAt(row - Required.at(this.tops, at), this.firstOf(at));
  }

  public counts(): ReadonlyMap<number, number> {
    const counts: Map<number, number> = new Map<number, number>();
    this.chunks.forEach((chunk, at) => {
      const first: number = this.firstOf(at);
      chunk.lines.forEach((line, i) => counts.set(first + line, Required.at(chunk.starts, i).length));
    });

    return counts;
  }

  public static unbroken(lineCount: number): WrappedRows {
    return new WrappedRows([WrapChunk.unbroken(lineCount)]);
  }
}
