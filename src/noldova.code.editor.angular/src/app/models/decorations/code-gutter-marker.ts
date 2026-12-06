/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TextPosition } from "@noldova/code.editor";

import { Resources } from "../../../resources.ts";
import type { CodeGutterActions } from "./code-gutter-actions.ts";

export class CodeGutterMarker {
  public readonly line: number;
  public readonly text: string;
  public readonly color: string;
  public readonly edge: string | null;
  public readonly colorsNumber: boolean;
  public readonly actions: CodeGutterActions | null;
  public readonly group: CodeGutterActions | null;

  public constructor(line: number, text: string, color: string, edge: string | null = null, colorsNumber: boolean = false,
    actions: CodeGutterActions | null = null, group: CodeGutterActions | null = null) {
    TextPosition.requireCount(line, Resources.lineParameter);

    this.line = line;
    this.text = text;
    this.color = color;
    this.edge = edge;
    this.colorsNumber = colorsNumber;
    this.actions = actions;
    this.group = group;
  }
}
