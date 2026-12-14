/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CommandLogger {
  public readonly logged: string[] = [];

  public log(message: string): void {
    this.logged.push(message);
  }
}
