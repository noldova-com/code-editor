/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";
import { page, server } from "vitest/browser";

const NAME_LIMIT: number = 255;
const LONG_NAME: string = `${"a-title-past-what-a-file-name-may-hold-".repeat(8)}.png`;
const SHORT_NAME: RegExp = /[\\/]a-title-past-what-a-file-name-may-hold-[\w-]*-[\da-f]{16}\.png$/u;

describe("A failed test's screenshot", () => {
  it("is saved under a short name when the test's name is longer than a file name may be", async () => {
    const saved: string = await page.screenshot({ path: `${server.config.attachmentsDir}/short-names/${LONG_NAME}` });

    expect(LONG_NAME.length).toBeGreaterThan(NAME_LIMIT);
    expect(saved).toMatch(SHORT_NAME);
    expect(saved.split(/[\\/]/u).at(-1)?.length).toBeLessThanOrEqual(NAME_LIMIT);
  });
});
