/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HeldPort } from "./held-port.fixture.ts";

/** Stands in for `MessageChannel`, which the background work goes on by, and passes a message on only when the test says so. */
export class HeldChannel {
  private static readonly made: HeldChannel[] = [];
  public readonly port1: HeldPort;
  public readonly port2: HeldPort;
  private isWaiting: boolean = false;

  public constructor() {
    this.port1 = new HeldPort(() => undefined);
    this.port2 = new HeldPort(() => {
      this.isWaiting = true;
    });
    HeldChannel.made.push(this);
  }

  public static takeOpen(): readonly HeldChannel[] {
    return HeldChannel.made.splice(0).filter(t => !t.port1.isClosed);
  }

  public runToEnd(): void {
    while (this.isWaiting) {
      this.isWaiting = false;
      this.port1.onmessage?.();
    }
  }
}
