/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mergeConfig } from "vitest/config";

import config from "./vitest.config.ts";

export default mergeConfig(config, { test: { fileParallelism: false } });
