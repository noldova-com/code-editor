/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LineAnchor } from "./line-anchor.js";
import { LineChange } from "./line-change.js";

// The changes and edited lines that became one change.
export class LineChangeGroup {
  private readonly parts: LineChange[];
  private outline: LineChange;

  public constructor(part: LineChange) {
    this.parts = [part];
    this.outline = part;
  }

  public get lines(): LineChange {
    return this.outline;
  }

  public get anchors(): readonly LineAnchor[] {
    return this.parts.flatMap(t => t.anchors.toArray());
  }

  public overlaps(other: LineChangeGroup): boolean {
    const a: LineChange = this.outline;
    const b: LineChange = other.outline;

    return a.originalStart < b.originalEnd && b.originalStart < a.originalEnd || a.modifiedStart < b.modifiedEnd && b.modifiedStart < a.modifiedEnd;
  }

  public add(other: LineChangeGroup): void {
    const a: LineChange = this.outline;
    const b: LineChange = other.outline;
    for (const part of other.parts)
      this.parts.push(part);
    this.outline = new LineChange(0, Math.min(a.originalStart, b.originalStart), Math.max(a.originalEnd, b.originalEnd),
      Math.min(a.modifiedStart, b.modifiedStart), Math.max(a.modifiedEnd, b.modifiedEnd));
  }
}
