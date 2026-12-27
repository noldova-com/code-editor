/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it, onTestFinished } from "vitest";
import { userEvent } from "vitest/browser";

import { EditorFixture } from "../../../fixtures/editor.fixture.ts";

const FIND: string = navigator.platform.startsWith("Mac") ? "{Meta>}f{/Meta}" : "{Control>}f{/Control}";
const SMOOTHING: string = "-webkit-font-smoothing";

describe("CodeEditorComponent, the strength of its text", () => {
  const smoothingOf = (view: EditorFixture, selector: string): readonly string[] =>
    [...new Set(view.all(selector).map(t => getComputedStyle(t).getPropertyValue(SMOOTHING)))];

  it.each(["Light", "Dark"])("draws the code, the text being composed and the line numbers at their usual strength, and the find bar as the kit does (%s)", async mode => {
    document.documentElement.setAttribute("data-nol-theme-mode", mode);
    onTestFinished(() => document.documentElement.removeAttribute("data-nol-theme-mode"));
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(5));
    view.editor.focus();
    await userEvent.keyboard(FIND);
    view.input.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
    view.input.dispatchEvent(new CompositionEvent("compositionupdate", { data: "a" }));
    await view.stableAsync();

    expect([".nol-code-editor-line span", ".nol-code-editor-number", ".nol-code-editor-composition"].map(t => smoothingOf(view, t))).toEqual([["auto"], ["auto"], ["auto"]]);
    expect(["noldova-find-bar input", "noldova-find-bar button", "noldova-find-bar [role=status]"].map(t => smoothingOf(view, t)))
      .toEqual([["antialiased"], ["antialiased"], ["antialiased"]]);
  });

  it("keeps every line and number where it is and as wide as with the kit's drawing", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.code(12, "function first(): void {}"));
    const boxes = (): readonly string[] => view.all(".nol-code-editor-line span, .nol-code-editor-number").map(t => {
      const box: DOMRect = t.getBoundingClientRect();

      return [box.left, box.top, box.width, box.height].join(" ");
    });
    const usual: readonly string[] = boxes();
    const kit: HTMLStyleElement = document.createElement("style");
    kit.textContent = `.nol-code-editor-scroller * { ${SMOOTHING}: antialiased !important; }`;
    document.head.append(kit);
    onTestFinished(() => kit.remove());

    expect(smoothingOf(view, ".nol-code-editor-line span")).toEqual(["antialiased"]);
    expect(boxes()).toEqual(usual);
  });
});
