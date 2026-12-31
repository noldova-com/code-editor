/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TextPosition } from "@noldova/code.editor";

import { Resources } from "../../resources.ts";

// Where the first of a row of clicks was, and the character it was on, or null on a row that shows no text of the document.
export class PressedPlace {
  public readonly character: TextPosition | null;
  private readonly clientX: number;
  private readonly clientY: number;

  public constructor(clientX: number, clientY: number, character: TextPosition | null) {
    this.clientX = clientX;
    this.clientY = clientY;
    this.character = character;
  }

  public isAt(clientX: number, clientY: number): boolean {
    return Math.abs(clientX - this.clientX) <= Resources.clickReachPixels && Math.abs(clientY - this.clientY) <= Resources.clickReachPixels;
  }
}
