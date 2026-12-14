/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PendingDelay {
  public readonly until: number;
  public readonly resolve: () => void;

  public constructor(until: number, resolve: () => void) {
    this.until = until;
    this.resolve = resolve;
  }
}
