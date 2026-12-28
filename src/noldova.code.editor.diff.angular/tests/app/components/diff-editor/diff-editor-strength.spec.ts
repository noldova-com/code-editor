/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { CodeTextStrength } from "@noldova/code.editor.angular";
import { DiffSide } from "@noldova/code.editor.diff";
import { describe, expect, it } from "vitest";

import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffAction } from "../../../../src/app/models/diff-action.ts";
import { DiffInputs } from "../../../fixtures/diff-inputs.fixture.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { ListedActions } from "../../../fixtures/listed-actions.fixture.ts";
import { PlatformFixture } from "../../../fixtures/platform.fixture.ts";

describe("DiffEditorComponent, the strength of its text", () => {
  it.each([DiffLayout.SideBySide, DiffLayout.Inline])("draws strong code, numbers and signs at their usual strength on macOS, and folds, buttons and headers as the kit does, in layout %s", async layout => {
    PlatformFixture.use("mac");
    const lines: readonly string[] = DiffFixture.lines(60);
    const view: DiffFixture = await DiffFixture.renderAsync(lines.join("\n"), lines.with(30, "changed").join("\n"), layout, null, undefined,
      { [DiffInputs.textStrength]: CodeTextStrength.Strong, [DiffInputs.headers]: true, [DiffInputs.actions]: new ListedActions([new DiffAction("stage", "add", "Stage change")]) });
    const smoothingOf = (selector: string): readonly string[] =>
      [...new Set(view.all(view.host, selector).map(t => getComputedStyle(t).getPropertyValue("-webkit-font-smoothing")))];

    expect([`${DiffSelectors.line}:not(${DiffSelectors.lineFold}) > span`, DiffSelectors.number, DiffSelectors.sign].map(smoothingOf)).toEqual([["auto"], ["auto"], ["auto"]]);
    expect([DiffSelectors.foldLabel, DiffSelectors.foldIcon, `${DiffSelectors.strip} button`, DiffSelectors.header].map(smoothingOf))
      .toEqual([["antialiased"], ["antialiased"], ["antialiased"], ["antialiased"]]);
  });

  it.each<[string, DiffLayout, DiffSide | null]>([
    ["side by side", DiffLayout.SideBySide, null],
    ["inline", DiffLayout.Inline, null],
    ["without an original", DiffLayout.SideBySide, DiffSide.Original],
    ["without a modified", DiffLayout.SideBySide, DiffSide.Modified]
  ])("draws every line as the kit does until its owner asks for strong text, and changes at once while it is open, %s", async (_case, layout, missing) => {
    PlatformFixture.use("mac");
    const original: string = missing === DiffSide.Original ? "" : "a\nb\nc";
    const modified: string = missing === DiffSide.Modified ? "" : "a\nX\nc";
    const view: DiffFixture = await DiffFixture.renderAsync(original, modified, layout, null, undefined, {}, missing);
    const drawn = (): readonly string[] =>
      [...new Set(view.all(view.host, `${DiffSelectors.line}, ${DiffSelectors.number}`).map(t => getComputedStyle(t).getPropertyValue("-webkit-font-smoothing")))];
    expect(drawn()).toEqual(["antialiased"]);

    for (const [strength, smoothing] of [[CodeTextStrength.Strong, "auto"], [CodeTextStrength.Thin, "antialiased"]]) {
      view.fixture.componentRef.setInput(DiffInputs.textStrength, strength);
      await view.stableAsync();

      expect(drawn()).toEqual([smoothing]);
    }
  });
});
