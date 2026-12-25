/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class KeptTopCase {
  public readonly name: string;
  public readonly topRow: number;
  public readonly leastRows: number;
  public readonly shownRow: number;

  public constructor(name: string, topRow: number, leastRows: number, shownRow: number) {
    this.name = name;
    this.topRow = topRow;
    this.leastRows = leastRows;
    this.shownRow = shownRow;
  }
}
