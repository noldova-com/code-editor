/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LateScrollCase {
  public readonly name: string;
  public readonly broken: number;
  public readonly pane: number;
  public readonly scrolled: number;

  public constructor(name: string, broken: number, pane: number, scrolled: number) {
    this.name = name;
    this.broken = broken;
    this.pane = pane;
    this.scrolled = scrolled;
  }
}
