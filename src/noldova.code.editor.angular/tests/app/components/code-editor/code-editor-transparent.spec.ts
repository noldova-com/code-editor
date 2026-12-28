/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { afterEach, describe, expect, it } from "vitest";

import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { PagePicture } from "../../../fixtures/page-picture.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";

const BEHIND: string = "rgb(0, 128, 128)";
const CLEAR: string = "rgba(0, 0, 0, 0)";
const LINES: string = Array.from({ length: 40 }, (_, i) => `line ${i} ${"█word ".repeat(60)}`).join("\n");

describe("CodeEditorComponent without a background", () => {
  const grounds = (view: EditorFixture): readonly string[] =>
    [view.host, view.one(".nol-code-editor-line-number")].map(t => getComputedStyle(t).backgroundColor);

  afterEach(() => {
    document.body.style.backgroundColor = "";
    document.documentElement.removeAttribute("data-nol-theme-mode");
  });

  it("paints the kit's code color behind its text and its line numbers, and clips no code, unless its owner asks for none", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(LINES);
    const code: string = PageStyle.paintOf("var(--nol-code)", view.host);
    const content: HTMLElement = view.one(".nol-code-editor-content");

    const before: readonly string[] = [...grounds(view), getComputedStyle(content).clipPath];
    view.fixture.componentRef.setInput("transparent", true);
    await view.stableAsync();
    const without: readonly string[] = grounds(view);
    view.fixture.componentRef.setInput("transparent", false);
    await view.stableAsync();

    expect(code).not.toBe(CLEAR);
    expect(before).toEqual([code, code, "none"]);
    expect(without).toEqual([CLEAR, CLEAR]);
    expect([...grounds(view), getComputedStyle(content).clipPath]).toEqual(before);
  });

  it.each([["Light", "ltr"], ["Light", "rtl"], ["Dark", "ltr"], ["Dark", "rtl"]])(
    "shows what lies behind it, and never the code scrolled sideways beneath its line numbers (%s, %s)", async (mode, direction) => {
      document.body.style.backgroundColor = BEHIND;
      const view: EditorFixture = await EditorFixture.renderAsync(LINES);
      document.documentElement.setAttribute("data-nol-theme-mode", mode);
      view.host.dir = direction;
      view.fixture.componentRef.setInput("transparent", true);
      await view.stableAsync();
      const gutter: HTMLElement = view.one(".nol-code-editor-gutter");
      const before: PagePicture = await PagePicture.takeAsync(view.host);

      view.scroller.scrollLeft = direction === "rtl" ? -205 : 205;
      await EditorFixture.nextFrameAsync();
      await view.stableAsync();
      const after: PagePicture = await PagePicture.takeAsync(view.host);

      const numbers: readonly string[] = before.colorsOf(gutter);
      expect(Math.abs(view.scroller.scrollLeft)).toBe(205);
      expect(numbers.filter(t => t === BEHIND).length).toBeGreaterThan(numbers.length / 2);
      expect(new Set(numbers).size).toBeGreaterThan(2);
      expect(after.colorsOf(gutter).findIndex((t, index) => t !== numbers[index])).toBe(-1);
      expect(after.colorsOf(view.host)).not.toEqual(before.colorsOf(view.host));
      expect(after.colorsOf(view.host)).toContain(BEHIND);
    });
});
