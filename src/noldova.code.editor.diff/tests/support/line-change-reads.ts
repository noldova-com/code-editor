/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { LineChange } from "@noldova/code.editor.diff";

// Counts how often the place of a change is read, so that a test can tell the growth of a mapping without a clock.
export class LineChangeReads {
  public static during(work: () => void): number {
    const startOf: LineChange["startOf"] = LineChange.prototype.startOf;
    let reads: number = 0;
    LineChange.prototype.startOf = function (this: LineChange, ...reading: Parameters<LineChange["startOf"]>): number {
      reads++;

      return startOf.apply(this, reading);
    };
    try {
      work();
    }
    finally {
      LineChange.prototype.startOf = startOf;
    }

    return reads;
  }
}
