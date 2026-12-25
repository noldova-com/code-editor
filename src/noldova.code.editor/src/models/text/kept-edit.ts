/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LineRun } from "./line-run.js";
import type { TextEdit } from "./text-edit.js";
import type { TextRange } from "./text-range.js";

// An edit that puts back lines a change took out, without making one text of them first.
export class KeptEdit implements TextEdit {
  public readonly range: TextRange;
  public readonly run: LineRun;

  public constructor(range: TextRange, run: LineRun) {
    this.range = range;
    this.run = run;
  }

  public get text(): string {
    return LineRun.textOf(this.run);
  }

  public static contentOf(edit: TextEdit): string | LineRun {
    return edit instanceof KeptEdit ? edit.run : edit.text;
  }
}
