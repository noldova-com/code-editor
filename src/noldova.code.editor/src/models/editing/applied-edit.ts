/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { KeptEdit } from "../text/kept-edit.js";
import { LineRun } from "../text/line-run.js";
import { TextEdit } from "../text/text-edit.js";
import type { TextRange } from "../text/text-range.js";

export class AppliedEdit {
  public readonly oldRange: TextRange;
  public readonly newRange: TextRange;
  public readonly oldLength: number;
  public readonly length: number;
  public readonly oldOffset: number;
  private readonly oldContent: string | LineRun;
  private readonly content: string | LineRun;

  public constructor(oldRange: TextRange, newRange: TextRange, oldText: string | LineRun, text: string | LineRun, oldOffset: number) {
    this.oldRange = oldRange;
    this.newRange = newRange;
    this.oldContent = oldText;
    this.content = text;
    this.oldLength = oldText.length;
    this.length = text.length;
    this.oldOffset = oldOffset;
  }

  public get oldText(): string {
    return LineRun.textOf(this.oldContent);
  }

  public get text(): string {
    return LineRun.textOf(this.content);
  }

  public inverse(): TextEdit {
    return this.oldContent instanceof LineRun ? new KeptEdit(this.newRange, this.oldContent) : new TextEdit(this.newRange, this.oldContent);
  }
}
