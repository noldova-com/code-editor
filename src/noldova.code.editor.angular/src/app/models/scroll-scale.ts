/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";

export class ScrollScale {
  public readonly height: number;
  private readonly ratio: number;

  public constructor(contentHeight: number, viewportHeight: number) {
    this.height = Math.min(contentHeight, Resources.maxScrollHeight);
    this.ratio = contentHeight > this.height && this.height > viewportHeight ? (contentHeight - viewportHeight) / (this.height - viewportHeight) : 1;
  }

  public topOf(scrollTop: number): number {
    return scrollTop * this.ratio;
  }

  public scrollTopOf(top: number): number {
    return top / this.ratio;
  }
}
