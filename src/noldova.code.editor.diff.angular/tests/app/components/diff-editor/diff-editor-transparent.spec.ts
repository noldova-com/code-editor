/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it, vi } from "vitest";

import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";

const CLEAR: string = "rgba(0, 0, 0, 0)";
const LONG: string = "word ".repeat(60);
const BEFORE: string = `same ${LONG}\nold\nlast\n`;
const AFTER: string = `same ${LONG}\nnew\nadded\nmore\nlast\n`;

describe("DiffEditorComponent without a background", () => {
  const grounds = (view: DiffFixture): readonly string[] =>
    [view.host, ...view.all(view.host, ".nol-diff-editor-header, noldova-code-editor, .nol-code-editor-line-number:not(.nol-code-editor-row-spacer)")]
      .map(t => getComputedStyle(t).backgroundColor);

  it.each([DiffLayout.SideBySide, DiffLayout.Inline])("lets what lies behind it show in both sides and their headers, and keeps the changes' colors (%s)", async layout => {
    const view: DiffFixture = await DiffFixture.renderAsync(BEFORE, AFTER, layout, null, undefined, { headers: true });
    const code: string = PageStyle.paintOf("var(--nol-code)", view.host);
    const paints = (): readonly string[] => view.all(view.host, ".nol-code-editor-row > .nol-code-editor-paint").map(t => getComputedStyle(t).backgroundColor);
    const before: readonly string[] = grounds(view);
    const changes: readonly string[] = paints();

    view.fixture.componentRef.setInput("transparent", true);
    await view.stableAsync();

    expect(new Set(before)).toEqual(new Set([code, CLEAR]));
    expect(before[0]).toBe(code);
    expect(new Set(grounds(view))).toEqual(new Set([CLEAR]));
    expect(changes.length).toBeGreaterThan(0);
    expect(paints()).toEqual(changes);
  });

  it.each([["ltr", 0], ["ltr", 1], ["rtl", 0], ["rtl", 1]])("ends each side's code at the edge of its line numbers however far either is scrolled sideways, and draws a blank's stripes across both (%s, side %i)", async (direction, side) => {
    const view: DiffFixture = await DiffFixture.renderAsync(BEFORE, AFTER, DiffLayout.SideBySide, null, undefined, { transparent: true });
    view.host.dir = direction;
    await view.stableAsync();
    const clip: string = direction === "rtl" ? "inset(0px 100px 0px 0px)" : "inset(0px 0px 0px 100px)";
    view.one(view.pane(side), ".nol-code-editor-scroller").scrollLeft = direction === "rtl" ? -100 : 100;
    await vi.waitFor(() => expect([0, 1].map(t => getComputedStyle(view.one(view.pane(t), ".nol-code-editor-content")).clipPath)).toEqual([clip, clip]), { timeout: 10_000 });

    const pane: DOMRect = view.one(view.pane(0), ".nol-code-editor-scroller").getBoundingClientRect();
    const blanks: readonly HTMLElement[] = view.all(view.pane(0), ".nol-code-editor-row.nol-code-editor-row-spacer");
    expect(blanks.length).toBeGreaterThan(0);
    expect(blanks.every(t => getComputedStyle(t, "::before").backgroundImage.startsWith("repeating-linear-gradient("))).toBe(true);
    expect(blanks.map(t => t.getBoundingClientRect()).every(t => t.left <= pane.left && t.right >= pane.right)).toBe(true);
  });
});
