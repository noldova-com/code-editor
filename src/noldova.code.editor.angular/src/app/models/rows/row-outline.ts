/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RowOutline {
  public readonly color: string;
  public readonly top: boolean;
  public readonly bottom: boolean;

  public constructor(color: string, top: boolean, bottom: boolean) {
    this.color = color;
    this.top = top;
    this.bottom = bottom;
  }
}
