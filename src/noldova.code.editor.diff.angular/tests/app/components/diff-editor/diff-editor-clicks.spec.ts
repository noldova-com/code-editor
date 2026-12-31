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

describe("DiffEditorComponent, double and triple clicks", () => {
  it.each([[DiffLayout.SideBySide, 0], [DiffLayout.SideBySide, 1], [DiffLayout.Inline, 0]])("selects a word and a line in layout %s, pane %i, with its drawn box", async (layout, pane) => {
    const text: string = "firstlongword second\nnext";
    const view: DiffFixture = await DiffFixture.renderAsync(text, `${text} more`, layout);
    const line: HTMLElement = view.all(view.pane(pane), DiffSelectors.line).find(t => t.textContent.startsWith("firstlong")) ?? view.host;
    const position: { readonly x: number; readonly y: number } = { x: 24, y: line.getBoundingClientRect().height / 2 };
    const selected: string[] = [];
    view.view(pane).selectionsChange.subscribe(t => selected.push(t.select(s => `${s.anchor.line}:${s.anchor.column}>${s.head.line}:${s.head.column}`).toArray().join()));
    const seenAsync = async (): Promise<readonly unknown[]> => {
      await view.fixture.whenStable();
      const tops: readonly number[] = view.all(view.pane(pane), ".nol-code-editor-selection").map(t => t.getBoundingClientRect().top - line.getBoundingClientRect().top);

      return [selected.at(-1), tops];
    };
    await userEvent.dblClick(line, { position });
    const word: readonly unknown[] = await seenAsync();
    await userEvent.tripleClick(line, { position });

    expect([word, await seenAsync()]).toEqual([["0:0>0:13", [0]], ["0:0>1:0", [0]]]);
  });
});
