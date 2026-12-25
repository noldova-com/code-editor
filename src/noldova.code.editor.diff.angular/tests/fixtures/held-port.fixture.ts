/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class HeldPort {
  public onmessage: (() => void) | null = null;
  public isClosed: boolean = false;
  private readonly posted: () => void;

  public constructor(posted: () => void) {
    this.posted = posted;
  }

  public postMessage(): void {
    this.posted();
  }

  public close(): void {
    this.isClosed = true;
  }
}
