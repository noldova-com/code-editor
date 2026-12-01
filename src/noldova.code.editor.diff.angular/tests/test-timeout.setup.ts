/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { vi } from "vitest";

const TEST_TIMEOUT_MILLISECONDS: number = 60000;

vi.setConfig({ testTimeout: TEST_TIMEOUT_MILLISECONDS });
