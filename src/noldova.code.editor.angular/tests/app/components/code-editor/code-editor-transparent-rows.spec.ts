/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { List } from "@noldova/context.collections";
import { describe, expect, it, onTestFinished } from "vitest";
import { page } from "vitest/browser";

import { CodeDecorations } from "../../../../src/app/models/decorations/code-decorations.ts";
import { CodeLineDecoration } from "../../../../src/app/models/decorations/code-line-decoration.ts";
import { DecoratedFixture } from "../../../fixtures/decorated.fixture.ts";
import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { PagePicture } from "../../../fixtures/page-picture.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";

const BEHIND: string = "rgb(0, 128, 128)";
const TINT: string = "rgba(200, 0, 0, 0.4)";
const ZOOMS: readonly number[] = [0.9, 1, 1.1, 1.25, 2];
const LINE_COUNTS: readonly number[] = [9, 99, 999];

describe("CodeEditorComponent's rows without a background", () => {
  const renderAsync = async (lineCount: number): Promise<DecoratedFixture> => {
    const view: DecoratedFixture = await DecoratedFixture.renderAsync(Array.from({ length: lineCount }, () => `${" ".repeat(80)}end`).join("\n"),
      [new CodeDecorations(new List<CodeLineDecoration>([new CodeLineDecoration(0, 2, TINT)]))]);
    view.fixture.componentRef.setInput("transparent", true);
    await view.fixture.whenStable();

    return view;
  };

  it.each(["ltr", "rtl"])("draws a changed line in one color across the edge of its line number, at each zoom and number of digits, scrolled sideways or not (%s)", async direction => {
    await page.viewport(1280, 900);
    const wall: HTMLElement = document.body.appendChild(document.createElement("div"));
    onTestFinished(() => wall.remove());
    wall.style.cssText = `display: flex; flex-wrap: wrap; width: 1200px; background-color: ${BEHIND}`;
    const views: DecoratedFixture[] = [];
    for (const lineCount of LINE_COUNTS)
      for (const zoom of ZOOMS) {
        const view: DecoratedFixture = await renderAsync(lineCount);
        view.host.style.cssText = `flex: none; width: 9rem; height: 3rem; zoom: ${zoom}`;
        view.host.dir = direction;
        views.push(view);
      }
    // The test bed takes each earlier editor off the page as it makes the next.
    wall.append(...views.map(t => t.host));
    const edgeOf = (view: DecoratedFixture): DOMRect => {
      const gutter: DOMRect = view.one(view.host, ".nol-code-editor-gutter").getBoundingClientRect();
      const row: DOMRect = view.at(".nol-code-editor-line-number", 0).getBoundingClientRect();

      return new DOMRect((direction === "rtl" ? gutter.left : gutter.right) - 5, row.top, 10, row.height);
    };
    const colorCountsAsync = async (): Promise<readonly number[]> => {
      await Promise.all(views.map(t => t.fixture.whenStable()));
      await EditorFixture.nextFrameAsync();
      const picture: PagePicture = await PagePicture.takeAsync(wall);
      const colors: readonly ReadonlySet<string>[] = views.map(t => new Set(picture.colorsIn(edgeOf(t))));
      expect(colors.some(t => t.has(BEHIND))).toBe(false);

      return colors.map(t => t.size);
    };
    const one: readonly number[] = views.map(() => 1);

    expect(await colorCountsAsync()).toEqual(one);
    for (const view of views)
      view.one(view.host, ".nol-code-editor-scroller").scrollLeft = direction === "rtl" ? -37 : 37;
    expect(await colorCountsAsync()).toEqual(one);
    expect(views.map(t => Math.round(Math.abs(t.one(t.host, ".nol-code-editor-scroller").scrollLeft)))).toEqual(views.map(() => 37));
  });

  it.each(["ltr", "rtl"])("starts a changed line's color after the strip of actions, scrolled sideways or not (%s)", async direction => {
    const view: DecoratedFixture = await renderAsync(9);
    view.host.dir = direction;
    view.fixture.componentRef.setInput("actionStrip", true);
    await view.fixture.whenStable();
    const gap = (): number => {
      const strip: DOMRect = view.at(".nol-code-editor-strip", 0).getBoundingClientRect();
      const paint: DOMRect = view.one(view.at(".nol-code-editor-row", 0), ".nol-code-editor-paint").getBoundingClientRect();

      return PageStyle.rem(direction === "rtl" ? strip.left - paint.right : paint.left - strip.right);
    };

    const before: number = gap();
    view.one(view.host, ".nol-code-editor-scroller").scrollLeft = direction === "rtl" ? -50 : 50;

    expect(before).toBe(0);
    await expect.poll(() => [Math.abs(view.one(view.host, ".nol-code-editor-scroller").scrollLeft), gap()], { timeout: 10_000 }).toEqual([50, 0]);
  });
});
