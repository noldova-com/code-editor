/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ActionBox {
  public readonly width: number;
  public readonly height: number;
  public readonly top: number;
  public readonly bottom: number;
  public readonly start: number;
  public readonly end: number;

  public constructor(width: number, height: number, top: number, bottom: number, start: number, end: number) {
    this.width = width;
    this.height = height;
    this.top = top;
    this.bottom = bottom;
    this.start = start;
    this.end = end;
  }

  public get insets(): readonly number[] {
    return [this.top, this.bottom, this.start, this.end];
  }

  public static of(action: HTMLElement, cell: DOMRect, strip: DOMRect, rem: (pixels: number) => number): ActionBox {
    const box: DOMRect = action.getBoundingClientRect();

    return new ActionBox(rem(box.width), rem(box.height), rem(box.top - cell.top), rem(cell.bottom - box.bottom), rem(box.left - strip.left), rem(strip.right - box.right));
  }
}
