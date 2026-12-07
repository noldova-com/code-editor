/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DiffSide } from "@noldova/code.editor.diff";

import { DiffLayout } from "../../src/app/enums/diff-layout.ts";

export class OneSideCase {
  public readonly name: string;
  public readonly original: string;
  public readonly modified: string;
  public readonly missing: DiffSide;
  public readonly numbers: readonly string[];
  public readonly kinds: readonly string[];
  public readonly header: readonly string[];
  public readonly status: string;
  public readonly layout: DiffLayout;

  public constructor(name: string, original: string, modified: string, missing: DiffSide, numbers: readonly string[], kinds: readonly string[], header: readonly string[],
    status: string, layout: DiffLayout = DiffLayout.SideBySide) {
    this.name = name;
    this.original = original;
    this.modified = modified;
    this.missing = missing;
    this.numbers = numbers;
    this.kinds = kinds;
    this.header = header;
    this.status = status;
    this.layout = layout;
  }

  public in(layout: DiffLayout): OneSideCase {
    return new OneSideCase(this.name, this.original, this.modified, this.missing, this.numbers, this.kinds, this.header, this.status, layout);
  }
}
