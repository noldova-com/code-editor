/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { DrawnSelections } from "../../../fixtures/drawn-selections.fixture.ts";

describe("DiffEditorComponent, double and triple clicks", () => {
  const selectedIn = (view: DiffFixture, pane: number): string[] => {
    const selected: string[] = [];
    view.view(pane).selectionsChange.subscribe(t => selected.push(t.select(s => `${s.anchor.line}:${s.anchor.column}>${s.head.line}:${s.head.column}`).toArray().join()));

    return selected;
  };
  const clickAsync = async (view: DiffFixture, pane: number, row: number, clicks: number): Promise<void> => {
    const line: HTMLElement = view.all(view.pane(pane), DiffSelectors.line)[row] ?? view.host;
    const options: { readonly position: { readonly x: number; readonly y: number } } = { position: { x: 24, y: line.getBoundingClientRect().height / 2 } };
    await (clicks === 2 ? userEvent.dblClick(line, options) : userEvent.tripleClick(line, options));
    await view.fixture.whenStable();
  };

  it.each([[DiffLayout.SideBySide, 0, 0], [DiffLayout.SideBySide, 1, 0], [DiffLayout.Inline, 0, 1]])(
    "selects a changed line's word and the whole line in layout %s, pane %i, with their drawn boxes", async (layout, pane, row) => {
      const view: DiffFixture = await DiffFixture.renderAsync("firstlongword second\nnext", "firstlongword third\nnext", layout);
      const selected: string[] = selectedIn(view, pane);
      const seen: (readonly unknown[])[] = [];
      for (const clicks of [2, 3]) {
        await clickAsync(view, pane, row, clicks);
        seen.push([selected.at(-1), DrawnSelections.of(view.pane(pane))]);
      }

      expect(seen).toEqual([["0:0>0:13", [`${row}:0-13`]], ["0:0>1:0", [`${row}:0-+`]]]);
    });

  it.each([[DiffLayout.Inline, 0], [DiffLayout.SideBySide, 1]])("selects no text beside a removed line or its spacer in layout %s", async (layout, pane) => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nremoved\nc\ntrailing", "a\nc", layout);
    const selected: string[] = selectedIn(view, pane);
    const seen: (readonly unknown[])[] = [];
    for (const clicks of [2, 3])
      for (const row of [1, 3]) {
        await clickAsync(view, pane, row, clicks);
        seen.push([selected.at(-1), DrawnSelections.of(view.pane(pane))]);
      }

    expect(seen).toEqual([["1:0>1:0", []], ["1:1>1:1", []], ["1:0>1:0", []], ["1:1>1:1", []]]);
  });
});
