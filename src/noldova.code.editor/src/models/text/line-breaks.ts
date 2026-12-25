/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources.js";

// How many line breaks a text has and how long the text after the last one is, without making its lines.
export class LineBreaks {
  public readonly count: number;
  public readonly tailLength: number;

  private constructor(count: number, tailLength: number) {
    this.count = count;
    this.tailLength = tailLength;
  }

  public static of(text: string): LineBreaks {
    let count: number = 0;
    for (let at: number = text.indexOf(Resources.lineFeed); at !== -1; at = text.indexOf(Resources.lineFeed, at + 1))
      count++;
    for (let at: number = text.indexOf(Resources.carriageReturn); at !== -1; at = text.indexOf(Resources.carriageReturn, at + 1)) {
      if (!text.startsWith(Resources.lineFeed, at + 1))
        count++;
    }

    return new LineBreaks(count, text.length - Math.max(text.lastIndexOf(Resources.lineFeed), text.lastIndexOf(Resources.carriageReturn)) - 1);
  }
}
