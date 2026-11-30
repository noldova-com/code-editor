/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { ScrollScale } from "../../../src/app/models/scroll-scale.ts";

describe("ScrollScale", () => {
  const limit: number = 30_000_000;

  it("keeps a content within the browser's largest element as tall as it is, its scroll positions its own", () => {
    const scale: ScrollScale = new ScrollScale(limit, 300);

    expect([scale.height, scale.topOf(1234.5), scale.scrollTopOf(1234.5)]).toEqual([limit, 1234.5, 1234.5]);
  });

  it("holds a taller content at the limit and maps its scroll range onto the content's, ends to ends", () => {
    const scale: ScrollScale = new ScrollScale(36_000_300, 300);

    expect([scale.height, scale.topOf(0), scale.topOf(limit - 300), scale.topOf((limit - 300) / 2)]).toEqual([limit, 0, 36_000_000, 18_000_000]);
    expect([scale.scrollTopOf(0), scale.scrollTopOf(36_000_000), scale.scrollTopOf(scale.topOf(12_345))]).toEqual([0, limit - 300, 12_345]);
  });

  it("keeps its scroll positions its own when the view is as tall as the limit", () => {
    const scale: ScrollScale = new ScrollScale(2 * limit, limit);

    expect([scale.height, scale.topOf(500), scale.scrollTopOf(500)]).toEqual([limit, 500, 500]);
  });
});
