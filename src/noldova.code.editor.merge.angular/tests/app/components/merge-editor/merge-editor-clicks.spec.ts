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

import { DrawnSelections } from "../../../fixtures/drawn-selections.fixture.ts";
import { MergeFixture } from "../../../fixtures/merge.fixture.ts";

describe("MergeEditorComponent, double and triple clicks", () => {
  it.each(["ours", "theirs", "result"])("selects a word and a line in %s, with its drawn box, and changes no text", async name => {
    const view: MergeFixture = await MergeFixture.renderAsync("firstlongword second\nb\n", "firstlongword second\nX\n", "firstlongword second\nY\n");
    await MergeFixture.linesAsync(view, view.result);
    const pane: HTMLElement = name === "result" ? view.result : view.side(name === "ours" ? 0 : 1);
    const line: HTMLElement = view.one(pane, ".nol-code-editor-line");
    const position: { readonly x: number; readonly y: number } = { x: 24, y: view.box(line).height / 2 };
    const text: readonly string[] = view.texts(pane, ".nol-code-editor-line");
    const selected: string[] = [];
    view.view(pane).selectionsChange.subscribe(t => selected.push(t.select(s => `${s.anchor.line}:${s.anchor.column}>${s.head.line}:${s.head.column}`).toArray().join()));
    const seenAsync = async (): Promise<readonly unknown[]> => {
      await view.stableAsync();

      return [selected.at(-1), DrawnSelections.of(pane)];
    };
    await userEvent.dblClick(line, { position });
    const word: readonly unknown[] = await seenAsync();
    await userEvent.tripleClick(line, { position });

    expect([word, await seenAsync()]).toEqual([["0:0>0:13", ["0:0-13"]], ["0:0>1:0", ["0:0-+"]]]);
    expect(view.texts(pane, ".nol-code-editor-line")).toEqual(text);
  });
});
