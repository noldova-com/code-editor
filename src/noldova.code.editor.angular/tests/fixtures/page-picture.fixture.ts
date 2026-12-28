/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { page } from "vitest/browser";

export class PagePicture {
  private readonly box: DOMRect;
  private readonly width: number;
  private readonly pixels: Uint8ClampedArray;

  private constructor(box: DOMRect, width: number, pixels: Uint8ClampedArray) {
    this.box = box;
    this.width = width;
    this.pixels = pixels;
  }

  /** The colors inside the element's box, a pixel in from its edges, row by row. */
  public colorsOf(element: HTMLElement): readonly string[] {
    return this.colorsIn(element.getBoundingClientRect());
  }

  /** The colors inside a box of the page, a pixel in from its edges, row by row. */
  public colorsIn({ left, right, top, bottom }: DOMRect): readonly string[] {
    const scale: number = this.width / this.box.width;
    const colors: string[] = [];
    for (let y: number = Math.ceil((Math.max(top, this.box.top) - this.box.top) * scale) + 1; y < Math.floor((Math.min(bottom, this.box.bottom) - this.box.top) * scale) - 1; y++)
      for (let x: number = Math.ceil((left - this.box.left) * scale) + 1; x < Math.floor((right - this.box.left) * scale) - 1; x++) {
        const index: number = (y * this.width + x) * 4;
        colors.push(`rgb(${this.pixels[index]}, ${this.pixels[index + 1]}, ${this.pixels[index + 2]})`);
      }

    return colors;
  }

  public static async takeAsync(element: HTMLElement): Promise<PagePicture> {
    const box: DOMRect = element.getBoundingClientRect();
    const base64: string = await page.screenshot({ element, save: false });
    const bitmap: ImageBitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    const context: OffscreenCanvasRenderingContext2D | null = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
    if (Object.isNull(context))
      throw new Error("The browser gave no 2d context to read a screenshot.");
    context.drawImage(bitmap, 0, 0);

    return new PagePicture(box, bitmap.width, context.getImageData(0, 0, bitmap.width, bitmap.height).data);
  }
}
