/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Exception } from "@noldova/context.exceptions";

import type { DiffSide } from "../enums/diff-side.js";
import { Resources } from "../resources.js";

export class MissingSideNotEmptyException extends Exception {
  public override readonly name: string = Resources.missingSideNotEmptyExceptionName;

  public readonly side: DiffSide;

  public constructor(side: DiffSide) {
    super(Resources.formatMissingSideNotEmpty(side));

    this.side = side;
  }
}
