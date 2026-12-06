/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StripMark {
  public readonly start: number;
  public readonly end: number;
  public readonly edge: string;
  public readonly fill: string;

  public constructor(start: number, end: number, edge: string, fill: string) {
    this.start = start;
    this.end = end;
    this.edge = edge;
    this.fill = fill;
  }

  public static of(strip: HTMLElement, rem: (pixels: number) => number): StripMark {
    const style: CSSStyleDeclaration = getComputedStyle(strip);

    return new StripMark(rem(Number.parseFloat(style.borderLeftWidth)), rem(Number.parseFloat(style.borderRightWidth)), style.borderLeftColor, style.backgroundColor);
  }
}
