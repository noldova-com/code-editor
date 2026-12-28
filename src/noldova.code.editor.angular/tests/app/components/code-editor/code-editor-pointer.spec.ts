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
import { CodeGutterAction } from "../../../../src/app/models/decorations/code-gutter-action.ts";
import { CodeGutterActions } from "../../../../src/app/models/decorations/code-gutter-actions.ts";
import { CodeGutterMarker } from "../../../../src/app/models/decorations/code-gutter-marker.ts";
import { CodeLineDecoration } from "../../../../src/app/models/decorations/code-line-decoration.ts";
import { CodeRangeDecoration } from "../../../../src/app/models/decorations/code-range-decoration.ts";
import { CodeFold } from "../../../../src/app/models/folding/code-fold.ts";
import { DecoratedFixture } from "../../../fixtures/decorated.fixture.ts";

const GUTTER: readonly string[] = [".nol-code-editor-gutter", ".nol-code-editor-number", ".nol-code-editor-sign", ".nol-code-editor-strip", ".nol-code-editor-fold-toggle"];

describe("CodeEditorComponent, the pointer over its parts", () => {
  const renderAsync = async (): Promise<DecoratedFixture> => {
    const actions: CodeGutterActions = new CodeGutterActions(new List<CodeGutterAction>([new CodeGutterAction("stage", "add", "Stage change")]), true);
    const markers: List<CodeGutterMarker> = new List<CodeGutterMarker>([new CodeGutterMarker(0, "+", "green", null, false, actions)]);
    const view: DecoratedFixture = await DecoratedFixture.renderAsync(Array.from({ length: 8 }, (_, i) => `line ${i}`).join("\n"),
      [new CodeDecorations(new List<CodeLineDecoration>(), new List<CodeRangeDecoration>(), markers)], [new CodeFold(1, 3, false), new CodeFold(5, 2, true)]);
    view.fixture.componentRef.setInput("actionStrip", true);
    await view.fixture.whenStable();

    return view;
  };
  const pointerOf = (view: DecoratedFixture, selector: string): string => getComputedStyle(view.at(selector, 0)).cursor;
  const press = (target: HTMLElement, type: string): void => {
    const box: DOMRect = target.getBoundingClientRect();
    target.dispatchEvent(new MouseEvent(type, { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2, bubbles: true, cancelable: true, button: 0 }));
  };

  it("is the arrow over the gutter, the text pointer over the code, and the hand over what can be clicked in the gutter", async () => {
    const view: DecoratedFixture = await renderAsync();

    expect(GUTTER.map(t => pointerOf(view, t))).toEqual(GUTTER.map(() => "default"));
    expect([".nol-code-editor-content", ".nol-code-editor-line span"].map(t => pointerOf(view, t))).toEqual(["text", "text"]);
    expect([".nol-code-editor-fold-icon", ".nol-code-editor-line-number.nol-code-editor-row-fold", ".nol-code-editor-strip button"].map(t => pointerOf(view, t)))
      .toEqual(["pointer", "pointer", "pointer"]);
  });

  it("stays the text pointer over the whole gutter while a drag that began in the code lasts, also one that moves the selected text", async () => {
    const view: DecoratedFixture = await renderAsync();
    view.fixture.componentRef.setInput("readOnly", false);
    const line: HTMLElement = view.one(view.at(".nol-code-editor-line", 0), "span");

    for (const selected of [new TextSelection(new TextPosition(3, 0)), new TextSelection(new TextPosition(0, 0), new TextPosition(0, 6))]) {
      view.fixture.componentInstance.select(new List<TextSelection>([selected]));
      await view.fixture.whenStable();
      press(line, "mousedown");
      await view.fixture.whenStable();
      expect([...GUTTER, ".nol-code-editor-fold-icon", ".nol-code-editor-row-fold", ".nol-code-editor-strip button"].map(t => pointerOf(view, t))).toEqual(
        [...GUTTER, "", "", ""].map(() => "text"));

      press(line, "mouseup");
      await view.fixture.whenStable();
      expect(GUTTER.map(t => pointerOf(view, t))).toEqual(GUTTER.map(() => "default"));
    }
  });

  it.each<[string, TextSelection, number, string, string]>([
    ["selects", new TextSelection(new TextPosition(0, 6)), 5, "one two", "0:1>0:5"],
    ["moves the selected text", new TextSelection(new TextPosition(0, 0), new TextPosition(0, 3)), 7, " twoone", "0:4>0:7"]
  ])("goes on with a drag that %s when another button is released, and ends it with the left one", async (_case, selected, end, text, last) => {
    const view: DecoratedFixture = await DecoratedFixture.renderAsync("one two", [], []);
    view.fixture.componentRef.setInput("readOnly", false);
    view.fixture.componentInstance.select(new List<TextSelection>([selected]));
    await view.fixture.whenStable();
    const seen: string[] = [];
    view.fixture.componentInstance.selectionsChange.subscribe(t => seen.push(t.select(u => `${u.anchor.line}:${u.anchor.column}>${u.head.line}:${u.head.column}`).toArray().join(" ")));
    const line: HTMLElement = view.at(".nol-code-editor-line", 0);
    const row: DOMRect = line.getBoundingClientRect();
    const mouse = (target: EventTarget, type: string, column: number, button: number, buttons: number): void => {
      const point: MouseEventInit = { clientX: DecoratedFixture.columnLeft(line, column), clientY: row.top + row.height / 2 };
      target.dispatchEvent(new MouseEvent(type, { ...point, bubbles: true, cancelable: true, button, buttons }));
    };
    const shown = (): readonly string[] => [view.fixture.componentInstance.document().text(), pointerOf(view, ".nol-code-editor-gutter")];

    mouse(line, "mousedown", 1, 0, 1);
    mouse(document, "mousemove", 4, 0, 1);
    mouse(document, "mouseup", 4, 1, 1);
    await view.fixture.whenStable();
    const during: readonly string[] = shown();
    mouse(document, "mousemove", end, 0, 1);
    mouse(document, "mouseup", end, 0, 0);
    await view.fixture.whenStable();

    expect(during).toEqual(["one two", "text"]);
    expect([shown(), seen.at(-1)]).toEqual([[text, "default"], last]);
  });

  it("is the arrow over the whole column of a one-line text in a tall view, the text pointer beside it, and a press below the line still reaches the text", async () => {
    const view: DecoratedFixture = await DecoratedFixture.renderAsync("one line", [], []);
    view.host.style.height = "40rem";
    await view.fixture.whenStable();
    const scroller: HTMLElement = view.one(view.host, ".nol-code-editor-scroller");
    const box: DOMRect = scroller.getBoundingClientRect();
    const gutter: DOMRect = view.one(view.host, ".nol-code-editor-gutter").getBoundingClientRect();
    const across: readonly number[] = [gutter.left + 1, gutter.left + gutter.width / 2, gutter.right - 1, gutter.right + 1, box.right - 1];
    const targetAt = (x: number, y: number): Element => document.elementFromPoint(x, y) ?? view.host;
    const pointersAt = (y: number): readonly string[] => across.map(t => getComputedStyle(targetAt(t, y)).cursor);
    const expected: readonly string[] = ["default", "default", "default", "text", "text"];

    expect([box.top + 1, box.top + box.height / 2, box.bottom - 1].map(pointersAt)).toEqual([expected, expected, expected]);
    expect([scroller.scrollHeight, scroller.scrollWidth]).toEqual([scroller.clientHeight, scroller.clientWidth]);

    const seen: TextPosition[] = [];
    view.fixture.componentInstance.selectionsChange.subscribe(t => seen.push(...t.select(u => u.head)));
    const point: MouseEventInit = { clientX: box.right - 1, clientY: box.bottom - 1, bubbles: true, cancelable: true, button: 0 };
    targetAt(box.right - 1, box.bottom - 1).dispatchEvent(new MouseEvent("mousedown", point));
    await view.fixture.whenStable();
    const dragged: readonly string[] = pointersAt(box.bottom - 1);
    document.dispatchEvent(new MouseEvent("mouseup", point));

    expect(dragged).toEqual(["text", "text", "text", "text", "text"]);
    expect(seen.map(t => [t.line, t.column])).toEqual([[0, 8]]);
  });

  it("stays the arrow over the gutter while a line number is pressed", async () => {
    const view: DecoratedFixture = await renderAsync();

    press(view.at(".nol-code-editor-number", 0), "mousedown");
    await view.fixture.whenStable();
    const pressed: readonly string[] = GUTTER.map(t => pointerOf(view, t));
    press(view.at(".nol-code-editor-number", 0), "mouseup");

    expect(pressed).toEqual(GUTTER.map(() => "default"));
  });
});
