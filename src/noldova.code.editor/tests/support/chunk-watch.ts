/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BinarySearchService } from "@noldova/context.collections";

import { LineChunk } from "@noldova/code.editor/models/text/line-chunk.js";

export class ChunkWatch {
  public readonly sourceLengths: number[] = [];
  public readonly replacedLineCounts: number[] = [];
  public searches: number = 0;
  public lineReads: number = 0;
  public rangeReads: number = 0;

  public whileOpening<T>(work: () => T): T {
    const ofSource: typeof LineChunk.ofSource = LineChunk.ofSource;
    const lengths: number[] = this.sourceLengths;
    LineChunk.ofSource = (source: string, starts: readonly number[], textEnds: readonly number[]): LineChunk => {
      lengths.push(source.length);

      return ofSource.call(LineChunk, source, starts, textEnds);
    };
    try {
      return work();
    }
    finally {
      LineChunk.ofSource = ofSource;
    }
  }

  public whileReading<T>(work: () => T): T {
    const floorIndex: typeof BinarySearchService.floorIndex = BinarySearchService.floorIndex;
    const textAt: LineChunk["textAt"] = LineChunk.prototype.textAt;
    const linesText: LineChunk["linesText"] = LineChunk.prototype.linesText;
    const watch: ChunkWatch = this;
    BinarySearchService.floorIndex = (...search: Parameters<typeof floorIndex>): ReturnType<typeof floorIndex> => {
      watch.searches++;

      return floorIndex.apply(BinarySearchService, search);
    };
    LineChunk.prototype.textAt = function (this: LineChunk, line: number): string {
      watch.lineReads++;

      return textAt.call(this, line);
    };
    LineChunk.prototype.linesText = function (this: LineChunk, from: number, to: number): string {
      watch.rangeReads++;

      return linesText.call(this, from, to);
    };
    try {
      return work();
    }
    finally {
      BinarySearchService.floorIndex = floorIndex;
      LineChunk.prototype.textAt = textAt;
      LineChunk.prototype.linesText = linesText;
    }
  }

  public whileEditing(work: () => void): void {
    const replace: LineChunk["replace"] = LineChunk.prototype.replace;
    const counts: number[] = this.replacedLineCounts;
    LineChunk.prototype.replace = function (this: LineChunk, start: number, deleteCount: number, texts: readonly string[], endings: readonly string[]): void {
      counts.push(this.lineCount);
      replace.call(this, start, deleteCount, texts, endings);
    };
    try {
      work();
    }
    finally {
      LineChunk.prototype.replace = replace;
    }
  }
}
