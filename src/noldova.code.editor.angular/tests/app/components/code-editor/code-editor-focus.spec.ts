/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { OutputRefSubscription } from "@angular/core";
import { TextPosition, TextSelection } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { ScrolledEditorFixture } from "../../../fixtures/scrolled-editor.fixture.ts";

const FIND: string = navigator.platform.startsWith("Mac") ? "{Meta>}f{/Meta}" : "{Control>}f{/Control}";

describe("CodeEditorComponent, the focus of a scrolled view", () => {
  describe.each<[string, number]>([["down", 0], ["down and to the side", 400]])("scrolled %s", (_place, left) => {
    it.each<[string, (view: ScrolledEditorFixture) => void, (line: number, column: number) => readonly string[]]>([
      ["a click", t => t.press(), (line, column) => [`${line}:${column}>${line}:${column}`]],
      ["a click with Shift", t => t.press({ shiftKey: true }), (line, column) => [`0:0>${line}:${column}`]],
      ["a click with Alt", t => t.press({ altKey: true }), (line, column) => ["0:0>0:0", `${line}:${column}>${line}:${column}`]],
      ["a drag that selects", t => t.select(2), (line, column) => [`${line}:${column}>${line + 2}:${column}`]],
      ["a drop", t => t.drop("XY"), (line, column) => [`${line}:${column}>${line}:${column + 2}`]]
    ])("stays where it is at %s, which lands where the pointer is", async (_case, act, expected) => {
      const scrolled: ScrolledEditorFixture = await ScrolledEditorFixture.renderAsync();
      await scrolled.scrollAsync(150, left);
      const place: readonly number[] = scrolled.place;
      const carets: readonly string[] = expected(scrolled.middleLine, scrolled.middleColumn);

      act(scrolled);
      await scrolled.settledAsync();

      expect(place[0]).toBeGreaterThan(0);
      expect(place[1]).toBe(left);
      expect([scrolled.place, scrolled.view.carets()]).toEqual([place, carets]);
      expect(document.activeElement).toBe(scrolled.view.input);
    });

    it("stays where it is at a click after it lost the focus", async () => {
      const scrolled: ScrolledEditorFixture = await ScrolledEditorFixture.renderAsync();
      scrolled.press();
      await scrolled.settledAsync();
      scrolled.view.input.blur();
      await scrolled.scrollAsync(150, left);
      const place: readonly number[] = scrolled.place;
      const caret: string = `${scrolled.middleLine}:${scrolled.middleColumn}`;

      scrolled.press();
      await scrolled.settledAsync();

      expect([scrolled.place, scrolled.view.carets()]).toEqual([place, [`${caret}>${caret}`]]);
    });

    it.each<[string, (view: ScrolledEditorFixture) => void, number]>([
      ["a click", t => t.press({ altKey: true }), 0],
      ["a drag up", t => t.select(-2, { altKey: true }), -2],
      ["a drag down", t => t.select(2, { altKey: true }), 2]
    ])("stays where it is at %s with Alt before the old caret, on a line above it or left of it on its line, after it lost the focus", async (_case, act, rows) => {
      const scrolled: ScrolledEditorFixture = await ScrolledEditorFixture.renderAsync();
      await scrolled.scrollAsync(50, left);
      const place: readonly number[] = scrolled.place;
      const line: number = scrolled.middleLine;
      const column: number = scrolled.middleColumn;

      for (const old of [190, line + Math.max(0, rows)]) {
        await scrolled.leaveCaretAsync(old, 290);
        await scrolled.scrollAsync(50, left);
        act(scrolled);
        await scrolled.settledAsync();

        expect([scrolled.place, scrolled.view.carets()]).toEqual([place, [`${line}:${column}>${line + rows}:${column}`, `${old}:290>${old}:290`]]);
      }
    });

    it("stays where it is when its owner focuses it, and brings the caret into view once the person types", async () => {
      const scrolled: ScrolledEditorFixture = await ScrolledEditorFixture.renderAsync();
      await scrolled.scrollAsync(150, left);
      const place: readonly number[] = scrolled.place;

      scrolled.view.editor.focus();
      await scrolled.settledAsync();
      expect([scrolled.place, scrolled.view.editor.hasFocus()]).toEqual([place, true]);
      await userEvent.keyboard("x");
      await scrolled.settledAsync();

      expect([scrolled.place[0], scrolled.view.carets()]).toEqual([0, ["0:1>0:1"]]);
      const caret: DOMRect = scrolled.view.one(".nol-code-editor-caret").getBoundingClientRect();
      const box: DOMRect = scrolled.view.scroller.getBoundingClientRect();
      expect(caret.left >= box.left && caret.right <= box.right).toBe(true);
    });

    it("stays where it is when the find bar closes", async () => {
      const scrolled: ScrolledEditorFixture = await ScrolledEditorFixture.renderAsync();
      scrolled.view.editor.focus();
      await userEvent.keyboard(FIND);
      await scrolled.settledAsync();
      await scrolled.scrollAsync(150, left);
      const place: readonly number[] = scrolled.place;

      await userEvent.keyboard("{Escape}");
      await scrolled.settledAsync();

      expect([scrolled.place, scrolled.view.editor.hasFocus(), scrolled.view.all("noldova-find-bar").length]).toEqual([place, true, 0]);
    });
  });

  it("shows the caret and takes more text when its owner undoes a new line while the view announces it", async () => {
    const scrolled: ScrolledEditorFixture = await ScrolledEditorFixture.renderAsync();
    const view: EditorFixture = scrolled.view;
    const lines: number = view.document.lineCount;
    await scrolled.leaveCaretAsync(lines - 1, 0);
    await scrolled.scrollAsync(0, 0);
    view.editor.selectionsChange.subscribe(() => {
      if (view.document.lineCount > lines)
        view.history.undo();
    });
    view.editor.focus();

    await userEvent.keyboard("{Enter}");
    await scrolled.settledAsync();
    expect([view.document.lineCount, scrolled.showsCaret]).toEqual([lines, true]);
    await userEvent.keyboard("x");
    await scrolled.settledAsync();

    expect([view.document.lineText(lines - 1).slice(0, 5), view.carets()]).toEqual(["xline", [`${lines - 1}:1>${lines - 1}:1`]]);
  });

  it("shows the caret its owner places while the view announces a click", async () => {
    const scrolled: ScrolledEditorFixture = await ScrolledEditorFixture.renderAsync();
    await scrolled.scrollAsync(150, 0);
    const place: readonly number[] = scrolled.place;
    const owned: TextSelection = new TextSelection(new TextPosition(20, 0));
    const subscription: OutputRefSubscription = scrolled.view.editor.selectionsChange.subscribe(() => {
      subscription.unsubscribe();
      scrolled.view.editor.select(new List<TextSelection>([owned]));
    });

    scrolled.press();
    await scrolled.settledAsync();

    expect(scrolled.place[0]).toBeLessThan(place[0] ?? 0);
    expect(scrolled.showsCaret).toBe(true);
  });
});
