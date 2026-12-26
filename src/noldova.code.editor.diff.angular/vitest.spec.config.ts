/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mergeConfig } from "vitest/config";

import config from "./vitest.config.ts";
import { TestHangGuard } from "../noldova.code.editor.angular/scripts/test-hang-guard.ts";

export default mergeConfig(config, { plugins: [new TestHangGuard()] });
