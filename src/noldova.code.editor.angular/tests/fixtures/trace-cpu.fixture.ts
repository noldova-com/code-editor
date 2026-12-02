/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TraceCpu {
  public readonly longestTask: number;
  public readonly total: number;

  public constructor(longestTask: number, total: number) {
    this.longestTask = longestTask;
    this.total = total;
  }
}
