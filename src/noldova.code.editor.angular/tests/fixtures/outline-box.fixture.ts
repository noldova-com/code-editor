/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OutlineBox {
  public readonly top: number;
  public readonly bottom: number;
  public readonly start: number;
  public readonly end: number;
  public readonly color: string;
  public readonly offset: number;

  public constructor(top: number, bottom: number, start: number, end: number, color: string, offset: number) {
    this.top = top;
    this.bottom = bottom;
    this.start = start;
    this.end = end;
    this.color = color;
    this.offset = offset;
  }

  public static run(line: number, color: string, rows: number): readonly OutlineBox[] {
    return Array.from({ length: rows }, (_, row) => new OutlineBox(row === 0 ? line : 0, row === rows - 1 ? line : 0, line, line, color, 0));
  }

  public static of(row: HTMLElement, rem: (pixels: number) => number): OutlineBox | null {
    const drawn: HTMLElement | null = row.querySelector<HTMLElement>(".nol-code-editor-outline");
    if (Object.isNull(drawn))
      return null;
    const box: DOMRect = drawn.getBoundingClientRect();
    const cell: DOMRect = row.getBoundingClientRect();
    const style: CSSStyleDeclaration = getComputedStyle(drawn);

    return new OutlineBox(rem(Number.parseFloat(style.borderTopWidth)), rem(Number.parseFloat(style.borderBottomWidth)), rem(Number.parseFloat(style.borderLeftWidth)),
      rem(Number.parseFloat(style.borderRightWidth)), style.borderLeftColor,
      rem(Math.abs(box.top - cell.top) + Math.abs(box.bottom - cell.bottom) + Math.abs(box.left - cell.left) + Math.abs(box.right - cell.right)));
  }
}
