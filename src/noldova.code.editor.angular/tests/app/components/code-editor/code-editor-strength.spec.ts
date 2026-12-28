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

import { CodeTextStrength } from "../../../../src/app/enums/code-text-strength.ts";
import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { PlatformFixture } from "../../../fixtures/platform.fixture.ts";

const FIND: string = navigator.platform.startsWith("Mac") ? "{Meta>}f{/Meta}" : "{Control>}f{/Control}";
const SMOOTHING: string = "-webkit-font-smoothing";

describe("CodeEditorComponent, the strength of its text", () => {
  const smoothingOf = (view: EditorFixture, selector: string): readonly string[] =>
    [...new Set(view.all(selector).map(t => getComputedStyle(t).getPropertyValue(SMOOTHING)))];

  it.each(["Light", "Dark"])("draws strong code, text being composed and line numbers at their usual strength on macOS, and the find bar as the kit does (%s)", async mode => {
    PlatformFixture.use("mac");
    document.documentElement.setAttribute("data-nol-theme-mode", mode);
    onTestFinished(() => document.documentElement.removeAttribute("data-nol-theme-mode"));
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(5));
    view.fixture.componentRef.setInput("textStrength", CodeTextStrength.Strong);
    view.editor.focus();
    await userEvent.keyboard(FIND);
    view.input.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
    view.input.dispatchEvent(new CompositionEvent("compositionupdate", { data: "a" }));
    await view.stableAsync();

    expect([".nol-code-editor-line span", ".nol-code-editor-number", ".nol-code-editor-composition"].map(t => smoothingOf(view, t))).toEqual([["auto"], ["auto"], ["auto"]]);
    expect(["noldova-find-bar input", "noldova-find-bar button", "noldova-find-bar [role=status]"].map(t => smoothingOf(view, t)))
      .toEqual([["antialiased"], ["antialiased"], ["antialiased"]]);
  });

  it("draws its text as the kit does until its owner asks for strong text, and changes at once while it is open", async () => {
    PlatformFixture.use("mac");
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(5));
    const parts = (): readonly (readonly string[])[] => [".nol-code-editor-line span", ".nol-code-editor-number"].map(t => smoothingOf(view, t));
    expect(parts()).toEqual([["antialiased"], ["antialiased"]]);

    for (const [strength, drawn] of [[CodeTextStrength.Strong, "auto"], [CodeTextStrength.Thin, "antialiased"]]) {
      view.fixture.componentRef.setInput("textStrength", strength);
      await view.stableAsync();

      expect(parts()).toEqual([[drawn], [drawn]]);
    }
  });

  it.each(["windows", "linux"])("ignores the strength on %s", async platform => {
    PlatformFixture.use(platform);
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(5));
    view.fixture.componentRef.setInput("textStrength", CodeTextStrength.Strong);
    await view.stableAsync();

    expect([".nol-code-editor-line span", ".nol-code-editor-number"].map(t => smoothingOf(view, t))).toEqual([["antialiased"], ["antialiased"]]);
  });

  it("keeps every line and number where it is and as wide in both strengths", async () => {
    PlatformFixture.use("mac");
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.code(12, "function first(): void {}"));
    const boxes = (): readonly string[] => view.all(".nol-code-editor-line span, .nol-code-editor-number").map(t => {
      const box: DOMRect = t.getBoundingClientRect();

      return [box.left, box.top, box.width, box.height].join(" ");
    });
    const thin: readonly string[] = boxes();

    view.fixture.componentRef.setInput("textStrength", CodeTextStrength.Strong);
    await view.stableAsync();

    expect(smoothingOf(view, ".nol-code-editor-line span")).toEqual(["auto"]);
    expect(boxes()).toEqual(thin);
  });
});
