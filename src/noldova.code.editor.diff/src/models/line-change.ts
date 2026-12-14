/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DiffSpan } from "@noldova/code.editor";
import { type IReadOnlyList, List } from "@noldova/context.collections";

import { DiffSide } from "../enums/diff-side.js";
import type { LineAnchor } from "./line-anchor.js";

export class LineChange {
  public readonly index: number;
  public readonly originalStart: number;
  public readonly originalEnd: number;
  public readonly modifiedStart: number;
  public readonly modifiedEnd: number;
  public readonly anchors: IReadOnlyList<LineAnchor>;

  public constructor(index: number, originalStart: number, originalEnd: number, modifiedStart: number, modifiedEnd: number,
    anchors: IReadOnlyList<LineAnchor> = new List<LineAnchor>()) {
    this.index = index;
    this.originalStart = originalStart;
    this.originalEnd = originalEnd;
    this.modifiedStart = modifiedStart;
    this.modifiedEnd = modifiedEnd;
    this.anchors = anchors;
  }

  public get originalLength(): number {
    return this.originalEnd - this.originalStart;
  }

  public get modifiedLength(): number {
    return this.modifiedEnd - this.modifiedStart;
  }

  public get sections(): IReadOnlyList<DiffSpan> {
    const sections: List<DiffSpan> = new List<DiffSpan>();
    let original: number = this.originalStart;
    let modified: number = this.modifiedStart;
    for (const anchor of this.anchors) {
      sections.add(new DiffSpan(original, anchor.original, modified, anchor.modified));
      original = anchor.original;
      modified = anchor.modified;
    }
    sections.add(new DiffSpan(original, this.originalEnd, modified, this.modifiedEnd));

    return sections;
  }

  public startOf(side: DiffSide): number {
    return side === DiffSide.Original ? this.originalStart : this.modifiedStart;
  }

  public endOf(side: DiffSide): number {
    return side === DiffSide.Original ? this.originalEnd : this.modifiedEnd;
  }
}
