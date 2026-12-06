/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class BarPlace {
  public readonly bar: HTMLElement | undefined;
  public readonly pane: number;
  public readonly row: number;

  public constructor(bar: HTMLElement | undefined, pane: number, row: number) {
    this.bar = bar;
    this.pane = pane;
    this.row = row;
  }
}
