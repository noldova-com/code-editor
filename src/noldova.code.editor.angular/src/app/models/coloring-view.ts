/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import type { Signal } from "@angular/core";

export class ColoringView {
  public readonly isColoring: Signal<boolean>;
  public readonly release: (() => void) | null;

  public constructor(isColoring: Signal<boolean>, release: (() => void) | null) {
    this.isColoring = isColoring;
    this.release = release;
  }
}
