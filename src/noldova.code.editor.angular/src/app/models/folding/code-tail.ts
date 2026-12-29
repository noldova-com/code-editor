/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LineSegment, TextPosition } from "@noldova/code.editor";
import type { IReadOnlyList } from "@noldova/context.collections";

// The closing line of a closed fold as the line that heads the fold shows it: without its indent, and in its own colors.
export class CodeTail {
  public readonly text: string;
  public readonly segments: IReadOnlyList<LineSegment>;
  public readonly start: TextPosition;
  public readonly end: TextPosition;

  public constructor(text: string, segments: IReadOnlyList<LineSegment>, start: TextPosition, end: TextPosition) {
    this.text = text;
    this.segments = segments;
    this.start = start;
    this.end = end;
  }
}
