/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TopLine {
  public readonly line: number;
  public readonly rest: number;

  public constructor(line: number, rest: number) {
    this.line = line;
    this.rest = rest;
  }
}
