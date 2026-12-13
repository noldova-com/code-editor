/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LineToken {
  public readonly text: string;
  public readonly line: number;
  public readonly start: number;

  public constructor(text: string, line: number, start: number) {
    this.text = text;
    this.line = line;
    this.start = start;
  }

  public get end(): number {
    return this.start + this.text.length;
  }
}
