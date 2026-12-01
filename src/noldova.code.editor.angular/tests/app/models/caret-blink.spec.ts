/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cdp } from "vitest/browser";

import { CaretBlink } from "../../../src/app/models/caret-blink.ts";

describe("CaretBlink", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the caret, then hides and shows it every 500 ms from each restart", () => {
    const blink: CaretBlink = new CaretBlink(window);
    const seen: boolean[] = [blink.shown()];

    blink.restart();
    for (const step of [499, 1, 499, 1, 300]) {
      vi.advanceTimersByTime(step);
      seen.push(blink.shown());
    }
    blink.restart();
    seen.push(blink.shown());
    vi.advanceTimersByTime(499);
    seen.push(blink.shown());
    vi.advanceTimersByTime(1);
    seen.push(blink.shown());

    expect(seen).toEqual([true, true, false, false, true, true, true, true, false]);
  });

  it("shows the caret and stops blinking once stopped or disposed", () => {
    const stopped: CaretBlink = new CaretBlink(window);
    const disposed: CaretBlink = new CaretBlink(window);
    stopped.restart();
    disposed.restart();
    vi.advanceTimersByTime(500);
    const hidden: readonly boolean[] = [stopped.shown(), disposed.shown()];

    stopped.stop();
    disposed[Symbol.dispose]();
    vi.advanceTimersByTime(2000);

    expect([hidden, [stopped.shown(), disposed.shown()]]).toEqual([[false, false], [true, true]]);
  });

  it("keeps the caret shown when the system asks for reduced motion", async () => {
    await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    try {
      const blink: CaretBlink = new CaretBlink(window);
      blink.restart();
      const seen: boolean[] = [];
      for (let step = 0; step < 4; step++) {
        vi.advanceTimersByTime(500);
        seen.push(blink.shown());
      }

      expect(seen).toEqual([true, true, true, true]);
    } finally {
      await cdp().send("Emulation.setEmulatedMedia", { features: [] });
    }
  });
});
