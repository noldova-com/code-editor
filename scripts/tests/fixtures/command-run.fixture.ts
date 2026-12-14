/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CommandLogger } from "./command-logger.fixture.js";

export class CommandRun {
  public readonly logger: CommandLogger;

  public constructor(logger: CommandLogger) {
    this.logger = logger;
  }
}
