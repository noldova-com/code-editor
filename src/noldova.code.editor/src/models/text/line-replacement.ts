/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LineReplacement {
  public readonly start: number;
  public readonly deleteCount: number;
  public readonly texts: readonly string[];
  public readonly endings: readonly string[];

  public constructor(start: number, deleteCount: number, texts: readonly string[], endings: readonly string[]) {
    this.start = start;
    this.deleteCount = deleteCount;
    this.texts = texts;
    this.endings = endings;
  }

  public get end(): number {
    return this.start + this.deleteCount;
  }
}
