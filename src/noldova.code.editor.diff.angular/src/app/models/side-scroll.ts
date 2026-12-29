/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { CodeEditorComponent } from "@noldova/code.editor.angular";
import { DiffSide } from "@noldova/code.editor.diff";

import { Resources } from "../../resources.ts";

export class SideScroll {
  public readonly original: CodeEditorComponent;
  public readonly modified: CodeEditorComponent;
  private readonly side: DiffSide;
  private followedAt: number | null = null;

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
    this.follower.scrollTo(this.scrolled.scrollPosition());
    this.followedAt = this.follower.scrollPosition();
  }

  // Whether a later scroll is only the browser's word, a frame late, that the other side has followed this one, and so moves nothing.
  public isEchoedBy(later: SideScroll): boolean {
    return !Object.isNull(this.followedAt) && later.scrolled === this.follower && Math.abs(later.scrolled.scrollPosition() - this.followedAt) < Resources.levelPixels;
  }

  private get follower(): CodeEditorComponent {
    return this.side === DiffSide.Original ? this.modified : this.original;
  }

  private get scrolled(): CodeEditorComponent {
    return this.side === DiffSide.Original ? this.original : this.modified;
  }
}
