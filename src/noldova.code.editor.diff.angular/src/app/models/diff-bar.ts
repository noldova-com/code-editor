/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CodeBarAction } from "@noldova/code.editor.angular";
import type { DiffSide } from "@noldova/code.editor.diff";
import type { IReadOnlyList } from "@noldova/context.collections";

export class DiffBar {
  public readonly side: DiffSide;
  public readonly note: string;
  public readonly icon: string | null;
  public readonly actions: IReadOnlyList<CodeBarAction>;
  public readonly background: string | null;
  public readonly color: string | null;

  public constructor(side: DiffSide, note: string, icon: string | null, actions: IReadOnlyList<CodeBarAction>, background: string | null = null,
    color: string | null = null) {
    this.side = side;
    this.note = note;
    this.icon = icon;
    this.actions = actions;
    this.background = background;
    this.color = color;
  }
}
