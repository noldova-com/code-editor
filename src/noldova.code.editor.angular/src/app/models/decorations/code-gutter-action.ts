/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IconName } from "@noldova/ui.components.angular";

export class CodeGutterAction {
  public readonly id: string;
  public readonly icon: IconName;
  public readonly label: string;

  public constructor(id: string, icon: IconName, label: string) {
    this.id = id;
    this.icon = icon;
    this.label = label;
  }
}
