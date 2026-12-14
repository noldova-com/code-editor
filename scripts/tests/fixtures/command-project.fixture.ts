/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CommandRun } from "./command-run.fixture.js";

export class CommandProject {
  public readonly vitest: CommandRun;

  public constructor(vitest: CommandRun) {
    this.vitest = vitest;
  }
}
