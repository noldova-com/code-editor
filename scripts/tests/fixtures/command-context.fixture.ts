/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CommandLogger } from "./command-logger.fixture.js";
import { CommandPage } from "./command-page.fixture.js";
import { CommandProject } from "./command-project.fixture.js";
import { CommandRun } from "./command-run.fixture.js";

export class CommandContext {
  public readonly logger: CommandLogger = new CommandLogger();
  public readonly project: CommandProject = new CommandProject(new CommandRun(this.logger));
  public readonly page: CommandPage;

  public constructor(answerAsync: () => Promise<unknown>) {
    this.page = new CommandPage(answerAsync);
  }
}
