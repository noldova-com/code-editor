/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it, vi } from "vitest";

import { MergeFixture } from "../../../fixtures/merge.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";

const CLEAR: string = "rgba(0, 0, 0, 0)";
const LONG: string = "word ".repeat(60);

describe("MergeEditorComponent without a background", () => {
  const renderAsync = async (): Promise<MergeFixture> => {
    const view: MergeFixture = await MergeFixture.renderAsync(`a ${LONG}\nb\nc\n`, `a ${LONG}\nX\nc\n`, `a ${LONG}\nY\nc\n`);
    await MergeFixture.linesAsync(view, view.result);

    return view;
  };
  const groundOf = (element: HTMLElement): string => getComputedStyle(element).backgroundColor;
  const grounds = (view: MergeFixture): readonly string[] =>
    [view.host, ...view.all(view.host, ".nol-merge-editor-bar, noldova-code-editor, .nol-code-editor-line-number")].map(t => groundOf(t));

  it("lets what lies behind it show in every pane and its bar, and keeps the conflicts' colors", async () => {
    const view: MergeFixture = await renderAsync();
    const code: string = PageStyle.paintOf("var(--nol-code)", view.host);
    const panel: string = PageStyle.paintOf("var(--nol-panel)", view.host);
    const paints = (): readonly string[] => view.all(view.host, ".nol-code-editor-row > .nol-code-editor-paint").map(t => groundOf(t));
    const before: readonly string[] = [groundOf(view.host), groundOf(view.one(view.host, ".nol-merge-editor-bar"))];
    const conflicts: readonly string[] = paints();

    view.fixture.componentRef.setInput("transparent", true);
    await view.stableAsync();

    expect(before).toEqual([code, panel]);
    expect(new Set(grounds(view))).toEqual(new Set([CLEAR]));
    expect(conflicts.length).toBeGreaterThan(0);
    expect(paints()).toEqual(conflicts);
  });

  it("keeps the cards of its panels", async () => {
    const view: MergeFixture = await renderAsync();
    const panel: string = PageStyle.paintOf("var(--nol-panel)", view.host);

    view.fixture.componentRef.setInput("panels", true);
    view.fixture.componentRef.setInput("transparent", true);
    await view.stableAsync();

    expect([view.column(0), view.column(1), view.output].map(t => groundOf(t))).toEqual([panel, panel, panel]);
  });

  it.each(["ltr", "rtl"])("ends each pane's code at the edge of its line numbers however far it is scrolled sideways (%s)", async direction => {
    const view: MergeFixture = await renderAsync();
    view.host.dir = direction;
    view.fixture.componentRef.setInput("transparent", true);
    await view.stableAsync();
    const panes: readonly HTMLElement[] = [view.side(0), view.side(1), view.result];

    for (const pane of panes)
      view.one(pane, ".nol-code-editor-scroller").scrollLeft = direction === "rtl" ? -100 : 100;

    const clip: string = direction === "rtl" ? "inset(0px 100px 0px 0px)" : "inset(0px 0px 0px 100px)";
    await vi.waitFor(() => expect(panes.map(t => getComputedStyle(view.one(t, ".nol-code-editor-content")).clipPath)).toEqual([clip, clip, clip]), { timeout: 10_000 });
  });
});
