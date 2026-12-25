/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OtherLook {
  public readonly name: string;
  public readonly wrap: boolean;
  public readonly width: string;
  public readonly fontSize: string;

  public constructor(name: string, wrap: boolean, width: string, fontSize: string) {
    this.name = name;
    this.wrap = wrap;
    this.width = width;
    this.fontSize = fontSize;
  }
}
