/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ConditionValues, CoreConditions } from "@noldova/code.editor";
import { type MockInstance, onTestFinished, vi } from "vitest";

export class PlatformFixture {
  public static use(platform: string): void {
    const read: ConditionValues["get"] = ConditionValues.prototype.get;
    const spy: MockInstance<ConditionValues["get"]> = vi.spyOn(ConditionValues.prototype, "get").mockImplementation(function (this: ConditionValues, name: string) {
      return name === CoreConditions.platform.name ? platform : read.call(this, name);
    });
    onTestFinished(() => spy.mockRestore());
  }
}
