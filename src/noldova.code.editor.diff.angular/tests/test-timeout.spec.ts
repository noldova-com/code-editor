/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

describe("TestTimeout", () => {
  it("gives each spec 60 seconds, so a click-heavy spec passes on a runner several times slower than usual", ({ task }) => {
    expect(task.timeout).toBe(60000);
  });
});
