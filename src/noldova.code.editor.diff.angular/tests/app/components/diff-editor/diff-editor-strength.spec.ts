/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it } from "vitest";

import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffAction } from "../../../../src/app/models/diff-action.ts";
import { DiffInputs } from "../../../fixtures/diff-inputs.fixture.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { ListedActions } from "../../../fixtures/listed-actions.fixture.ts";

describe("DiffEditorComponent, the strength of its text", () => {
  it.each([DiffLayout.SideBySide, DiffLayout.Inline])("draws the code, numbers and signs at their usual strength, and folds, buttons and headers as the kit does, in layout %s", async layout => {
    const lines: readonly string[] = DiffFixture.lines(60);
    const view: DiffFixture = await DiffFixture.renderAsync(lines.join("\n"), lines.with(30, "changed").join("\n"), layout, null, undefined,
      { [DiffInputs.headers]: true, [DiffInputs.actions]: new ListedActions([new DiffAction("stage", "add", "Stage change")]) });
    const smoothingOf = (selector: string): readonly string[] =>
      [...new Set(view.all(view.host, selector).map(t => getComputedStyle(t).getPropertyValue("-webkit-font-smoothing")))];

    expect([`${DiffSelectors.line}:not(${DiffSelectors.lineFold}) > span`, DiffSelectors.number, DiffSelectors.sign].map(smoothingOf)).toEqual([["auto"], ["auto"], ["auto"]]);
    expect([DiffSelectors.foldLabel, DiffSelectors.foldIcon, `${DiffSelectors.strip} button`, DiffSelectors.header].map(smoothingOf))
      .toEqual([["antialiased"], ["antialiased"], ["antialiased"], ["antialiased"]]);
  });
});
