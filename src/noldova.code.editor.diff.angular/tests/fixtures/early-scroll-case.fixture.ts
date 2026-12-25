/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class EarlyScrollCase {
  public readonly name: string;
  public readonly broken: number;
  public readonly isBlank: boolean;

  public constructor(name: string, broken: number, isBlank: boolean) {
    this.name = name;
    this.broken = broken;
    this.isBlank = isBlank;
  }
}
