/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DiffLayout } from "../../src/app/enums/diff-layout.ts";

export class FirstRowCase {
  public readonly name: string;
  public readonly layout: DiffLayout;
  public readonly original: string;
  public readonly modified: string;
  public readonly pane: number;
  public readonly first: string;

  public constructor(name: string, layout: DiffLayout, original: string, modified: string, pane: number, first: string) {
    this.name = name;
    this.layout = layout;
    this.original = original;
    this.modified = modified;
    this.pane = pane;
    this.first = first;
  }
}
