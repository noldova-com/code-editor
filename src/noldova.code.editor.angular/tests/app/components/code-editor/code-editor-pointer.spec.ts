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

  it("stays the arrow over the gutter while a line number is pressed", async () => {
    const view: DecoratedFixture = await renderAsync();

    press(view.at(".nol-code-editor-number", 0), "mousedown");
    await view.fixture.whenStable();
    const pressed: readonly string[] = GUTTER.map(t => pointerOf(view, t));
    press(view.at(".nol-code-editor-number", 0), "mouseup");

    expect(pressed).toEqual(GUTTER.map(() => "default"));
  });
});
