/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class GutterEdge {
  public readonly left: number;
  public readonly width: number;
  public readonly heightLess: number;
  public readonly color: string;

  public constructor(left: number, width: number, heightLess: number, color: string) {
    this.left = left;
    this.width = width;
    this.heightLess = heightLess;
    this.color = color;
  }
}
