/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextPosition, TextSelection } from "@noldova/code.editor";
import type { LineChange } from "@noldova/code.editor.diff";
import { type IReadOnlyList, List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";

import type { DiffEditorComponent } from "../../../../src/app/components/diff-editor/diff-editor.component.ts";
import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import type { IDiffActions } from "../../../../src/app/interfaces/i-diff-actions.ts";
import { DiffAction } from "../../../../src/app/models/diff-action.ts";
import type { DiffActionEvent } from "../../../../src/app/models/diff-action-event.ts";
import { Resources } from "../../../../src/resources.ts";
import { DiffInputs } from "../../../fixtures/diff-inputs.fixture.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";

const ORIGINAL: string = "a\nb\nc\nd\ne\nf";
const MODIFIED: string = "a\nB\nc\nnew\nd\ne";
const STAGE: DiffAction = new DiffAction("stage", "add", "Stage change");
const REVERT: DiffAction = new DiffAction("revert", "undo", "Revert change");
const ACTIONS: IDiffActions = {
  actionsOf: (change: LineChange): IReadOnlyList<DiffAction> => new List<DiffAction>(change.index === 2 ? [REVERT] : [STAGE, REVERT])
};

const labels = (view: DiffFixture, pane: number): (string | null)[][] =>
  view.all(view.pane(pane), DiffSelectors.lineNumber).map(t => [...t.querySelectorAll("button")].map(b => b.getAttribute("aria-label")));

const buttonsOf = (view: DiffFixture, pane: number, row: number): HTMLButtonElement[] =>
  [...(view.all(view.pane(pane), DiffSelectors.lineNumber)[row] ?? view.host).querySelectorAll<HTMLButtonElement>("button")];

describe("DiffEditorComponent's actions", () => {
  it("shows each change's actions in a strip at the start of the modified side's gutter, on its first row or its first blank row, none on the original side or without actions, and emits a click with its change", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });
    const plain: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide);
    const clicks: DiffActionEvent[] = [];
    view.fixture.componentInstance.action.subscribe(t => clicks.push(t));
    const gutter: DOMRect = view.one(view.pane(1), ".nol-code-editor-gutter").getBoundingClientRect();
    const strips: readonly HTMLElement[] = view.all(view.pane(1), DiffSelectors.strip);

    expect([view.diff.changes.toArray().map(t => [t.originalStart, t.originalEnd, t.modifiedStart, t.modifiedEnd]), view.all(view.pane(0), DiffSelectors.strip).length,
      plain.all(plain.host, DiffSelectors.strip).length]).toEqual([[[1, 2, 1, 2], [3, 3, 3, 4], [5, 6, 6, 6]], 0, 0]);
    expect(labels(view, 1)).toEqual([[], ["Stage change", "Revert change"], [], ["Stage change", "Revert change"], [], [], ["Revert change"]]);
    expect(strips.map(t => [PageStyle.rem(t.getBoundingClientRect().left - gutter.left), PageStyle.rem(t.getBoundingClientRect().width)])).toEqual(strips.map(() => [0.5, 3.25]));
    buttonsOf(view, 1, 3)[0]?.click();
    buttonsOf(view, 1, 6)[0]?.click();

    expect(clicks.map(t => [t.change.index, t.action])).toEqual([[1, STAGE], [2, REVERT]]);
  });

  it("makes the change holding the caret the current one, counts the changes, shows the current change's actions without the pointer and tints its lines with the current colors", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });
    const editor: DiffEditorComponent = view.fixture.componentInstance;
    const opacities = (): string[] => [1, 3, 6].map(row => getComputedStyle(buttonsOf(view, 1, row)[0] ?? view.host).opacity);
    const paint = (pane: number, row: number): string => getComputedStyle(view.all(view.all(view.pane(pane), DiffSelectors.row)[row] ?? view.host, DiffSelectors.paint)[0] ?? view.host)
      .backgroundColor;
    const before: readonly unknown[] = [editor.changeCount(), editor.currentIndex(), opacities()];
    view.view(1).select(new List<TextSelection>([new TextSelection(new TextPosition(3, 0))]));
    await DomWait.untilAsync("the change takes the caret", () => editor.currentIndex() === 1);
    await view.stableAsync();
    const current: string = PageStyle.paintOf(Resources.addedCurrent, view.pane(1));
    const plain: string = PageStyle.paintOf(Resources.addedBackground, view.pane(1));

    expect(before).toEqual([3, null, ["0", "0", "0"]]);
    expect([editor.currentIndex(), opacities(), current === plain, paint(1, 3) === current, paint(1, 1) === plain, paint(0, 1) === PageStyle.paintOf(Resources.removedBackground, view.pane(0))])
      .toEqual([1, ["0", "1", "0"], false, true, true, true]);
    view.view(1).select(new List<TextSelection>([new TextSelection(new TextPosition(0, 0))]));
    await DomWait.untilAsync("no change holds the caret", () => Object.isNull(editor.currentIndex()));
  });

  it("shows the actions inline on each change's first row, a removed line's for a change that removes any, and emits a click with its change", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.Inline, null, undefined, { [DiffInputs.actions]: ACTIONS });
    const clicks: DiffActionEvent[] = [];
    view.fixture.componentInstance.action.subscribe(t => clicks.push(t));

    expect(labels(view, 0)).toEqual([[], ["Stage change", "Revert change"], [], [], ["Stage change", "Revert change"], [], [], ["Revert change"]]);
    buttonsOf(view, 0, 1)[1]?.click();
    buttonsOf(view, 0, 7)[0]?.click();

    expect(clicks.map(t => [t.change.index, t.action])).toEqual([[0, REVERT], [2, REVERT]]);
  });

  it("heads each side with its label, its removed or added line count and editable where it takes edits, 2rem tall above its pane, one header inline, and none when not asked", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.headers]: true });
    const inline: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.Inline, null, undefined, { [DiffInputs.headers]: true, [DiffInputs.readOnly]: true });
    const plain: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide);
    const texts = (fixture: DiffFixture): string[][] => fixture.all(fixture.host, DiffSelectors.header).map(t => [...t.children].map(c => c.textContent));
    const boxes = (fixture: DiffFixture): number[][] => {
      const host: DOMRect = fixture.host.getBoundingClientRect();

      return fixture.all(fixture.host, DiffSelectors.header).map((t, index) => {
        const box: DOMRect = t.getBoundingClientRect();
        const pane: DOMRect = fixture.pane(index).getBoundingClientRect();

        return [box.top - host.top, box.height, box.left - pane.left, box.width - pane.width, pane.top - box.bottom].map(n => PageStyle.rem(n));
      });
    };

    expect([texts(view), texts(inline), texts(plain)]).toEqual([[["Original", "−2"], ["Modified", "+2", "editable"]], [["Modified", "−2", "+2"]], []]);
    expect([boxes(view), boxes(inline), PageStyle.rem(plain.pane(0).getBoundingClientRect().top - plain.host.getBoundingClientRect().top)])
      .toEqual([[[0, 2, 0, 0, 0], [0, 2, 0, 0, 0]], [[0, 2, 0, 0, 0]], 0]);
  });
});
