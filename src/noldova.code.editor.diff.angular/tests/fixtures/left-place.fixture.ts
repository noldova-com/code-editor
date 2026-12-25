/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DiffLayout } from "../../src/app/enums/diff-layout.ts";

export class LeftPlace {
  public readonly name: string;
  public readonly before: string;
  public readonly after: string;
  public readonly row: number;
  public readonly from: DiffLayout;
  public readonly to: DiffLayout;
  public readonly shown: string;

  public constructor(name: string, before: string, after: string, row: number, from: DiffLayout, to: DiffLayout, shown: string) {
    this.name = name;
    this.before = before;
    this.after = after;
    this.row = row;
    this.from = from;
    this.to = to;
    this.shown = shown;
  }
}
