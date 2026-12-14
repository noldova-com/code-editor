/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type DiffSpan, Required } from "@noldova/code.editor";
import { Enumerable, type IReadOnlyList, List } from "@noldova/context.collections";

import { LineAnchor } from "../models/line-anchor.js";
import { LineChange } from "../models/line-change.js";
import { Resources } from "../resources.js";

export class LineChangeCodec {
  public static readonly width: number = Resources.lineChangeWidth;

  public static encode(changes: IReadOnlyList<DiffSpan>): Int32Array {
    const count: number = changes.count();
    const values: Int32Array = new Int32Array(count * LineChangeCodec.width);
    LineChangeCodec.encodeInto(values, changes, 0, count);

    return values;
  }

  public static encodeInto(values: Int32Array, changes: IReadOnlyList<DiffSpan>, start: number, end: number): void {
    for (const i of Enumerable.range(start, end - start)) {
      const change: DiffSpan = changes.get(i);
      values.set([change.originalStart, change.originalEnd, change.modifiedStart, change.modifiedEnd], i * LineChangeCodec.width);
    }
  }

  public static decode(values: Int32Array): IReadOnlyList<LineChange> {
    const changes: List<LineChange> = new List<LineChange>();
    for (const value of Enumerable.from(values).chunk(LineChangeCodec.width).where(t => t.length === LineChangeCodec.width)) {
      const originalStart: number = Required.at(value, Resources.originalStartOffset);
      const originalEnd: number = Required.at(value, Resources.originalEndOffset);
      const modifiedStart: number = Required.at(value, Resources.modifiedStartOffset);
      const modifiedEnd: number = Required.at(value, Resources.modifiedEndOffset);
      const last: LineChange | undefined = changes.lastOrDefault();
      if (last?.originalEnd === originalStart && last.modifiedEnd === modifiedStart)
        changes.set(last.index, new LineChange(last.index, last.originalStart, originalEnd, last.modifiedStart, modifiedEnd,
          last.anchors.append(new LineAnchor(originalStart, modifiedStart)).toList()));
      else
        changes.add(new LineChange(changes.count(), originalStart, originalEnd, modifiedStart, modifiedEnd));
    }

    return changes;
  }
}
