/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { BinarySearchService, ChunkedList } from "@noldova/context.collections";

import { ChangedLines } from "../models/text/changed-lines.js";
import type { TextChange } from "../models/text/text-change.js";
import { Resources } from "../resources.js";
import { Required } from "./required.js";

// What is known of each line of a document, and which lines are still to be read: those an edit changed, then those from the frontier on.
export class LineResults<T extends {} | null> {
  public readonly items: ChunkedList<T>;
  private readonly unread: T;
  private readonly keepsLast: boolean;
  private stale: number[] = [];
  private frontier: number = 0;

  public constructor(lineCount: number, unread: T, keepsLast: boolean, weigh?: (item: T) => number) {
    this.unread = unread;
    this.keepsLast = keepsLast;
    this.items = new ChunkedList<T>(Resources.tokenChunkLength, unread, lineCount, weigh);
  }

  public get firstUnread(): number {
    return this.stale.at(-1) ?? this.frontier;
  }

  public get readTo(): number {
    return this.frontier;
  }

  public get complete(): boolean {
    return this.firstUnread >= this.items.count();
  }

  public markRead(line: number): void {
    if (this.stale.at(-1) === line)
      this.stale.pop();
    else
      this.frontier = Math.max(this.frontier, line + 1);
  }

  // Only for a line before the first unread one: the stale lines are kept from last to first.
  public markUnread(line: number): void {
    if (line < this.firstUnread)
      this.stale.push(line);
  }

  public hasStaleBetween(from: number, to: number): boolean {
    const count: number = BinarySearchService.upperBound(this.stale, from, (a, b) => b - a);

    return count > 0 && Required.at(this.stale, count - 1) < to;
  }

  public follow(change: TextChange): readonly ChangedLines[] {
    const regions: readonly ChangedLines[] = ChangedLines.of(change);
    this.followStale(regions);
    if (this.areCloseTogether(regions))
      this.replaceTogether(regions);
    else
      for (const region of regions.toReversed())
        this.replaceOne(region);

    return regions;
  }

  private followStale(regions: readonly ChangedLines[]): void {
    const known: readonly number[] = this.stale.toReversed();
    const next: number[] = [];
    let at: number = 0;
    let delta: number = 0;
    let frontier: number = this.frontier;
    for (const region of regions) {
      if (region.end > this.frontier) {
        frontier = Math.min(frontier, region.start);
        break;
      }
      for (; at < known.length && Required.at(known, at) < region.start; at++)
        next.push(Required.at(known, at) + delta);
      while (at < known.length && Required.at(known, at) < region.end)
        at++;
      for (let index: number = 0; index < region.added; index++)
        next.push(region.start + delta + index);
      delta += region.delta;
    }
    for (; at < known.length && Required.at(known, at) < frontier; at++)
      next.push(Required.at(known, at) + delta);
    this.stale = next.reverse();
    this.frontier = frontier + delta;
  }

  // Taking lines out or in costs the list about a chunk, so many such regions near each other are written as one.
  private areCloseTogether(regions: readonly ChangedLines[]): boolean {
    const resized: number = regions.filter(t => t.delta !== 0).length;

    return resized > 1 && resized * Resources.tokenChunkLength > Required.at(regions, regions.length - 1).end - Required.at(regions, 0).start;
  }

  private replaceTogether(regions: readonly ChangedLines[]): void {
    const start: number = Required.at(regions, 0).start;
    const items: T[] = [];
    let line: number = start;
    for (const region of regions) {
      for (; line < region.start; line++)
        items.push(this.items.get(line));
      for (let index: number = 1; index < region.added; index++)
        items.push(this.unread);
      items.push(this.lastOf(region));
      line = region.end;
    }
    this.items.removeRange(start, line - start);
    this.items.insertRange(start, items);
  }

  private replaceOne(region: ChangedLines): void {
    const last: T = this.lastOf(region);
    const kept: number = Math.min(region.removed, region.added);
    if (region.delta > 0)
      this.items.insertRange(region.start + kept, new Array<T>(region.delta).fill(this.unread));
    else if (region.delta < 0)
      this.items.removeRange(region.start + kept, -region.delta);
    for (let index: number = 0; index < kept; index++)
      this.items.set(region.start + index, this.unread);
    this.items.set(region.start + region.added - 1, last);
  }

  private lastOf(region: ChangedLines): T {
    return this.keepsLast ? this.items.get(region.end - 1) : this.unread;
  }
}
