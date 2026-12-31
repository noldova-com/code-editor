/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextPosition, TextSelection } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";

import { CodeDecorations } from "../../../../src/app/models/decorations/code-decorations.ts";
import { CodeFold } from "../../../../src/app/models/folding/code-fold.ts";
import type { CodeInsertedRows } from "../../../../src/app/models/rows/code-inserted-rows.ts";
import { CodeSpacer } from "../../../../src/app/models/rows/code-spacer.ts";
import { ClickingMouse } from "../../../fixtures/clicking-mouse.fixture.ts";
import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { FoldOwner } from "../../../fixtures/fold-owner.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { RenderOptions } from "../../../fixtures/render-options.fixture.ts";

const TEXT: string = "one => two_2  end\nsecond line\nthird";

describe("CodeEditorComponent, double and triple clicks", () => {
  // Each drawn selection as its row and the columns its edges stand at; an edge one character past the text, where a line break ends, is "+", and one anywhere else "?".
  const drawn = (view: EditorFixture): readonly string[] => view.all(".nol-code-editor-selection").map(t => {
    const box: DOMRect = t.getBoundingClientRect();
    const rows: readonly string[] = view.texts(".nol-code-editor-line");
    const row: number = rows.findIndex((_, i) => Math.abs(view.lineBox(i).top - box.top) < 1);
    const length: number = rows[row]?.length ?? 0;
    const edges: readonly number[] = Array.from({ length: length + 1 }, (_, i) => view.columnLeft(row, i));
    const end: number = view.columnLeft(row, length);
    const breakEnd: number = end + (end - view.columnLeft(row, 0)) / length;
    const columnOf = (x: number): number | string => {
      const column: number = [...edges, breakEnd].findIndex(edge => Math.abs(PageStyle.rem(edge - x)) < 0.02);

      return column < 0 ? "?" : column > length ? "+" : column;
    };

    return `${row}:${columnOf(box.left)}-${columnOf(box.right)}`;
  });
  const shown = (view: EditorFixture): readonly unknown[] => [view.carets(), drawn(view)];
  const selectAsync = async (view: EditorFixture, ...selections: readonly TextSelection[]): Promise<void> => {
    view.editor.select(new List<TextSelection>(selections));
    await view.stableAsync();
  };
  const span = (startLine: number, startColumn: number, endLine: number, endColumn: number): TextSelection =>
    new TextSelection(new TextPosition(startLine, startColumn), new TextPosition(endLine, endColumn));

  it.each([
    ["a word, on its first half character", 0, 0.1, "0:0>0:3", "0:0-3"], ["a word, on its last half character", 2, 0.9, "0:0>0:3", "0:0-3"],
    ["signs, on their first half character", 4, 0.1, "0:4>0:6", "0:4-6"], ["signs, on their last half character", 5, 0.9, "0:4>0:6", "0:4-6"],
    ["a word with a digit and an underscore", 9, 0.5, "0:7>0:12", "0:7-12"], ["one space", 6, 0.9, "0:6>0:7", "0:6-7"], ["a run of spaces", 12, 0.1, "0:12>0:14", "0:12-14"],
    ["the last word, past the line's end", 17, 0.5, "0:14>0:17", "0:14-17"]
  ])("selects %s with a double click, the caret at its end", async (_case, column, within, selection, box) => {
    const view: EditorFixture = await EditorFixture.renderAsync(TEXT);
    const mouse: ClickingMouse = new ClickingMouse(view);
    await mouse.clickAsync(0, column, 2, {}, within);

    expect(shown(view)).toEqual([[selection], [box]]);
    const caret: DOMRect = view.one(".nol-code-editor-caret").getBoundingClientRect();
    expect(PageStyle.rem(caret.left - view.columnLeft(0, Number(selection.split(":").at(-1))))).toBeCloseTo(0, 1);
  });

  it("goes on by whole words both ways while the button is held, keeping the first word, and stops once it is let go", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(TEXT);
    const mouse: ClickingMouse = new ClickingMouse(view);
    await mouse.pressAsync(0, 8, 2);
    const seen: (readonly unknown[])[] = [];
    for (const [row, column] of [[0, 15], [1, 1], [0, 9], [0, 1]] as const) {
      await mouse.dragAsync(row, column);
      seen.push(shown(view));
    }
    await mouse.releaseAsync();
    await mouse.dragAsync(1, 8);

    expect(seen).toEqual([[["0:7>0:17"], ["0:7-17"]], [["0:7>1:6"], ["0:7-+", "1:0-6"]], [["0:7>0:12"], ["0:7-12"]], [["0:12>0:0"], ["0:0-12"]]]);
    expect(shown(view)).toEqual([["0:12>0:0"], ["0:0-12"]]);
  });

  it("selects a line with its line break with a triple click, or the last line's text, and goes on by lines both ways", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(TEXT);
    const mouse: ClickingMouse = new ClickingMouse(view);
    await mouse.clickAsync(2, 2, 3);
    const last: readonly unknown[] = shown(view);
    await mouse.pressAsync(1, 8, 3);
    const seen: (readonly unknown[])[] = [shown(view)];
    for (const [row, column] of [[1, 1], [2, 1], [0, 9]] as const) {
      await mouse.dragAsync(row, column);
      seen.push(shown(view));
    }
    await mouse.releaseAsync();

    expect(last).toEqual([["2:0>2:5"], ["2:0-5"]]);
    expect(seen).toEqual([[["1:0>2:0"], ["1:0-+"]], [["1:0>2:0"], ["1:0-+"]], [["1:0>2:5"], ["1:0-+", "2:0-5"]], [["2:0>0:0"], ["0:0-+", "1:0-+"]]]);
  });

  it("keeps the selection's start with Shift, and adds the word or line with Alt, also through a drag", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(TEXT);
    const mouse: ClickingMouse = new ClickingMouse(view);
    const seen: (readonly unknown[])[] = [];
    for (const [column, clicks, held] of [[8, 2, { shift: true }], [1, 2, { shift: true }], [8, 3, { shift: true }], [8, 2, { alt: true }], [8, 3, { alt: true }]] as const) {
      await selectAsync(view, span(0, 5, 0, 5));
      await mouse.clickAsync(clicks === 3 ? 1 : 0, column, clicks, held);
      seen.push(shown(view));
    }
    await selectAsync(view, span(0, 0, 0, 3));
    await mouse.pressAsync(1, 8, 2, { alt: true });
    await mouse.dragAsync(1, 2);
    await mouse.releaseAsync();

    expect(seen).toEqual([[["0:5>0:12"], ["0:5-12"]], [["0:5>0:0"], ["0:0-5"]], [["0:5>2:0"], ["0:5-+", "1:0-+"]], [["0:5>0:5", "0:7>0:12"], ["0:7-12"]], [["0:5>0:5", "1:0>2:0"], ["1:0-+"]]]);
    expect(shown(view)).toEqual([["0:0>0:3", "1:11>1:0"], ["0:0-3", "1:0-11"]]);
  });

  it.each([[2, "0:0>0:6", "0:0-6"], [3, "0:0>1:0", "0:0-+"]])("moves and drops no text with %i clicks inside a selection and a drag after them", async (clicks, selection, box) => {
    const view: EditorFixture = await EditorFixture.renderAsync(TEXT);
    const mouse: ClickingMouse = new ClickingMouse(view);
    await selectAsync(view, span(0, 0, 1, 6));
    await mouse.pressAsync(0, 1, clicks);
    await mouse.dragAsync(0, 4);
    await mouse.releaseAsync();

    expect([view.document.text(), view.all(".nol-code-editor-drop-caret").length, ...shown(view)]).toEqual([TEXT, 0, [selection], [box]]);
  });

  it("selects in a read-only view", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(TEXT, new RenderOptions(null, true));
    const mouse: ClickingMouse = new ClickingMouse(view);
    await mouse.clickAsync(1, 9, 2);
    const word: readonly unknown[] = shown(view);
    await mouse.clickAsync(0, 9, 3);

    expect([word, shown(view)]).toEqual([[["1:7>1:11"], ["1:7-11"]], [["0:0>1:0"], ["0:0-+"]]]);
  });

  it("selects a wrapped line's word on the row it is on, also past that row's end, and the whole line on all its rows", async () => {
    const words: string = Array.from({ length: 30 }, (_, i) => `word${i}`).join(" ");
    const view: EditorFixture = await EditorFixture.renderAsync(`${words}\nnext`);
    view.fixture.componentRef.setInput("wrap", true);
    await view.stableAsync();
    const mouse: ClickingMouse = new ClickingMouse(view);
    const rows: readonly string[] = view.texts(".nol-code-editor-line");
    const first: number = rows[0]?.length ?? 0;
    const second: number = rows[1]?.length ?? 0;
    await mouse.clickAsync(1, 1, 2);
    const word: readonly unknown[] = shown(view);
    await mouse.clickAsync(0, first, 2);
    const past: string = view.document.text().slice(...(view.carets()[0] ?? "").split(">").map(t => Number(t.split(":")[1])));
    await mouse.clickAsync(1, 1, 3);

    const length: number = rows[1]?.indexOf(" ") ?? 0;
    expect(rows.length).toBeGreaterThan(3);
    expect(word).toEqual([[`0:${first}>0:${first + length}`], [`1:0-${length}`]]);
    expect(past).toBe(" ");
    expect(view.carets()).toEqual(["0:0>1:0"]);
    expect(drawn(view).map(t => t.split(":")[0])).toEqual(rows.slice(0, -1).map((_, i) => String(i)));
    expect(second).toBeGreaterThan(length);
  });

  it("selects a line that heads a closed fold with all the lines it hides, and leaves the fold closed", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("if (a) {\n  b\n  c\nnext\nlast {\n  d");
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 2, true, null, true), new CodeFold(5, 1, true, null, true));
    const mouse: ClickingMouse = new ClickingMouse(view);
    const seen: (readonly string[])[] = [];
    for (const [row, column, clicks] of [[0, 1, 2], [0, 1, 3], [1, 1, 3], [2, 1, 3]] as const) {
      await mouse.clickAsync(row, column, clicks);
      seen.push([...view.carets(), ...drawn(view).slice(0, 1)]);
    }
    const copied: DataTransfer = new DataTransfer();
    view.one("textarea").dispatchEvent(new ClipboardEvent("copy", { clipboardData: copied, bubbles: true, cancelable: true }));

    expect(seen).toEqual([["0:0>0:2", "0:0-2"], ["0:0>3:0", "0:0-+"], ["3:0>4:0", "1:0-+"], ["4:0>5:3", "2:0-+"]]);
    expect(copied.getData("text/plain")).toBe("last {\n  d");
    expect([owner.asked, owner.closed]).toEqual([[], [1, 5]]);
  });

  it.each([["with no selection", false], ["inside a selection", true]])("selects the word the first click was on, %s, when showing its caret moved the view under the pointer", async (_case, isSelected) => {
    const view: EditorFixture = await EditorFixture.renderAsync(`${"ab ".repeat(100)}one => ${"b".repeat(300)}`);
    const mouse: ClickingMouse = new ClickingMouse(view);
    if (isSelected)
      await selectAsync(view, span(0, 290, 0, 310));
    view.scroller.scrollLeft += view.columnLeft(0, 303) - view.scroller.getBoundingClientRect().left - view.scroller.clientWidth;
    await view.stableAsync();
    const before: number = view.scroller.scrollLeft;
    await mouse.clickAsync(0, 302, 1, {}, 0.9);
    const moved: number = view.scroller.scrollLeft - before;
    await mouse.againAsync(2, 2);
    await mouse.nudgeAsync(-1);
    const word: readonly unknown[] = shown(view);
    await mouse.releaseAsync(2);
    await mouse.againAsync(3, 3);
    await mouse.releaseAsync(3);

    expect(moved).toBeGreaterThan(1);
    expect(word).toEqual([["0:300>0:303"], ["0:300-303"]]);
    expect(view.carets()).toEqual(["0:0>0:607"]);
  });

  it.each([2, 3])("places the caret with %i clicks on a row that shows no text of the document, and a drag over one goes only to it", async clicks => {
    const view: EditorFixture = await EditorFixture.renderAsync("one two\nthree");
    view.fixture.componentRef.setInput("decorations", new List<CodeDecorations>([new CodeDecorations(undefined, undefined, undefined,
      new List<CodeInsertedRows>([new CodeSpacer(1, 1), new CodeSpacer(2, 1)]))]));
    await view.stableAsync();
    const mouse: ClickingMouse = new ClickingMouse(view);
    const seen: (readonly unknown[])[] = [];
    for (const row of [1, 3]) {
      await mouse.clickAsync(row, 0, clicks);
      seen.push(shown(view));
    }
    await mouse.pressAsync(0, 5, clicks);
    await mouse.dragAsync(1, 0);
    await mouse.releaseAsync();

    expect(seen).toEqual([[["1:0>1:0"], []], [["1:5>1:5"], []]]);
    expect(view.carets()).toEqual([clicks === 2 ? "0:4>1:0" : "0:0>1:0"]);
  });

  it("leaves the view where it is when the last line in view is selected, though the caret is on the next one", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 100 }, (_, i) => `line ${i}`).join("\n"));
    const mouse: ClickingMouse = new ClickingMouse(view);
    const bottom: number = view.scroller.getBoundingClientRect().top + view.scroller.clientHeight;
    const last: number = view.all(".nol-code-editor-line").findLastIndex(t => t.getBoundingClientRect().bottom <= bottom);
    await mouse.clickAsync(last, 1, 3);

    expect([view.carets(), view.scroller.scrollTop]).toEqual([[`${last}:0>${last + 1}:0`], 0]);
  });
});
