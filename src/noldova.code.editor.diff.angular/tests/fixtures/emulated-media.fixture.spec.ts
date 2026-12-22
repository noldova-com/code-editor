/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterEach, describe, expect, it } from "vitest";

import { EmulatedMediaFixture } from "./emulated-media.fixture.ts";

describe("EmulatedMediaFixture", () => {
  afterEach(() => EmulatedMediaFixture.resetAsync());

  function emulated(): boolean[] {
    return [matchMedia("(prefers-reduced-motion: reduce)").matches, matchMedia("(forced-colors: active)").matches];
  }

  it("keeps what else is emulated when one setting changes", async () => {
    await EmulatedMediaFixture.emulateAsync("prefers-reduced-motion", "reduce");
    await EmulatedMediaFixture.emulateAsync("forced-colors", "active");

    expect(emulated()).toEqual([true, true]);
  });

  it("asks for no reduced motion and no forced colors on reset, whatever the machine prefers", async () => {
    await EmulatedMediaFixture.emulateAsync("prefers-reduced-motion", "reduce");
    await EmulatedMediaFixture.emulateAsync("forced-colors", "active");

    await EmulatedMediaFixture.resetAsync();

    expect([...emulated(), matchMedia("(prefers-reduced-motion: no-preference)").matches]).toEqual([false, false, true]);
  });
});
