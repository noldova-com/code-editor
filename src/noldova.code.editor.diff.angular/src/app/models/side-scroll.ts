/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CodeEditorComponent } from "@noldova/code.editor.angular";
import { DiffSide } from "@noldova/code.editor.diff";

import { Resources } from "../../resources.ts";

export class SideScroll {
  public readonly original: CodeEditorComponent;
  public readonly modified: CodeEditorComponent;
  private readonly side: DiffSide;

  public constructor(original: CodeEditorComponent, modified: CodeEditorComponent, side: DiffSide) {
    this.original = original;
    this.modified = modified;
    this.side = side;
  }

  public get isLevel(): boolean {
    return Math.abs(this.original.scrollPosition() - this.modified.scrollPosition()) < Resources.levelPixels;
  }

  public keep(): void {
    this.scrolled.keepTop();
  }

  public follow(): void {
    const other: CodeEditorComponent = this.side === DiffSide.Original ? this.modified : this.original;
    other.scrollTo(this.scrolled.scrollPosition());
  }

  private get scrolled(): CodeEditorComponent {
    return this.side === DiffSide.Original ? this.original : this.modified;
  }
}
