/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DiffLayout } from "../../src/app/enums/diff-layout.ts";

export class KeptRowCase {
  public readonly name: string;
  public readonly layout: DiffLayout;
  public readonly isRemoved: boolean;
  public readonly pane: number;

  public constructor(name: string, layout: DiffLayout, isRemoved: boolean, pane: number) {
    this.name = name;
    this.layout = layout;
    this.isRemoved = isRemoved;
    this.pane = pane;
  }
}
