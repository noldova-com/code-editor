/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ScrollEnd {
  public readonly scrollTop: number;
  public readonly largestScroll: number;
  public readonly lastLineInset: number;

  public constructor(scrollTop: number, largestScroll: number, lastLineInset: number) {
    this.scrollTop = scrollTop;
    this.largestScroll = largestScroll;
    this.lastLineInset = lastLineInset;
  }
}
