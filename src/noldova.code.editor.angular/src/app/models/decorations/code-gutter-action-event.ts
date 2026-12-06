/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CodeGutterAction } from "./code-gutter-action.ts";
import type { CodeGutterMarker } from "./code-gutter-marker.ts";

export class CodeGutterActionEvent {
  public readonly marker: CodeGutterMarker;
  public readonly action: CodeGutterAction;

  public constructor(marker: CodeGutterMarker, action: CodeGutterAction) {
    this.marker = marker;
    this.action = action;
  }
}
