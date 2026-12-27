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
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";

describe("DiffEditorComponent, the pointer over its parts", () => {
  it.each([DiffLayout.SideBySide, DiffLayout.Inline])("is the arrow over the numbers and signs, the text pointer over the code and the hand over a fold, in layout %s", async layout => {
    const lines: readonly string[] = DiffFixture.lines(60);
    const view: DiffFixture = await DiffFixture.renderAsync(lines.join("\n"), lines.with(30, "changed").join("\n"), layout);
    const pointersOf = (selector: string): readonly string[] => [...new Set(view.all(view.host, selector).map(t => getComputedStyle(t).cursor))];

    expect([DiffSelectors.gutter, `${DiffSelectors.lineNumber}:not(${DiffSelectors.rowFold}) ${DiffSelectors.number}`, `${DiffSelectors.lineNumber}:not(${DiffSelectors.rowFold}) ${DiffSelectors.sign}`]
      .map(pointersOf)).toEqual([["default"], ["default"], ["default"]]);
    expect([`${DiffSelectors.line}:not(${DiffSelectors.lineFold})`, `${DiffSelectors.lineNumber}${DiffSelectors.rowFold}`, DiffSelectors.foldIcon].map(pointersOf))
      .toEqual([["text"], ["pointer"], ["pointer"]]);
  });
});
