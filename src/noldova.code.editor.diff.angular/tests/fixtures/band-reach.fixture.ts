/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class BandReach {
  public readonly start: number;
  public readonly seam: number;
  public readonly end: number;
  public readonly paints: readonly string[];
  public readonly hatched: boolean;

  public constructor(start: number, seam: number, end: number, paints: readonly string[], hatched: boolean) {
    this.start = start;
    this.seam = seam;
    this.end = end;
    this.paints = paints;
    this.hatched = hatched;
  }
}
