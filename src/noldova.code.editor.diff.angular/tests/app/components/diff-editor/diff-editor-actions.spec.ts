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
import { describe, expect, it, onTestFinished } from "vitest";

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
import { RowKind } from "../../../fixtures/row-kind.fixture.ts";
import { ThemeMode } from "../../../fixtures/theme-mode.fixture.ts";

const ORIGINAL: string = "a\nb\nc\nd\ne\nf";
const MODIFIED: string = "a\nB\nc\nnew\nd\ne";
const STAGE: DiffAction = new DiffAction("stage", "add", "Stage change");
const REVERT: DiffAction = new DiffAction("revert", "undo", "Revert change");
const ACTIONS: IDiffActions = {
  actionsOf: (change: LineChange): IReadOnlyList<DiffAction> => new List<DiffAction>(change.index === 2 ? [REVERT] : [STAGE, REVERT])
};

describe("DiffEditorComponent's actions", () => {
  it("shows each change's actions in a strip at the start of the modified side's gutter, on its first row or its first blank row, none on the original side or without actions, and emits a click with its change", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });
    const clicks: DiffActionEvent[] = [];
    view.fixture.componentInstance.action.subscribe(t => clicks.push(t));
    const strips: readonly (readonly number[])[] = view.strips(1);
    const measured: readonly unknown[] = [view.diff.changes.toArray().map(t => [t.originalStart, t.originalEnd, t.modifiedStart, t.modifiedEnd]), view.all(view.pane(0), DiffSelectors.strip).length,
      view.actionLabels(1), strips];
    view.action(1, 3, 0).click();
    view.action(1, 6, 0).click();
    const clicked: readonly unknown[] = clicks.map(t => [t.change.index, t.action]);
    const plain: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide);

    expect(measured).toEqual([[[1, 2, 1, 2], [3, 3, 3, 4], [5, 6, 6, 6]], 0,
      [[], ["Stage change", "Revert change"], [], ["Stage change", "Revert change"], [], [], ["Revert change"]], strips.map(() => [0.5, 3.25])]);
    expect([clicked, plain.all(plain.host, DiffSelectors.strip).length]).toEqual([[[1, STAGE], [2, REVERT]], 0]);
  });

  it("makes the change holding the caret the current one, counts the changes, shows the current change's actions without the pointer and tints its lines with the current colors", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });
    const editor: DiffEditorComponent = view.fixture.componentInstance;
    const rows: readonly number[] = [1, 3, 6];
    const before: readonly unknown[] = [editor.changeCount(), editor.currentIndex(), rows.map(t => view.actionOpacity(1, t))];
    view.view(1).select(new List<TextSelection>([new TextSelection(new TextPosition(3, 0))]));
    await DomWait.untilAsync("the change takes the caret", () => editor.currentIndex() === 1);
    await view.stableAsync();
    const current: string = PageStyle.paintOf(Resources.addedCurrent, view.pane(1));
    const plain: string = PageStyle.paintOf(Resources.addedBackground, view.pane(1));

    expect(before).toEqual([3, null, ["0", "0", "0"]]);
    expect([editor.currentIndex(), rows.map(t => view.actionOpacity(1, t)), current === plain, view.rowPaint(1, 3) === current, view.rowPaint(1, 1) === plain,
      view.rowPaint(0, 1) === PageStyle.paintOf(Resources.removedBackground, view.pane(0)), view.kinds(1)[3]]).toEqual([1, ["0", "1", "0"], false, true, true, true, RowKind.Added]);
    view.view(1).select(new List<TextSelection>([new TextSelection(new TextPosition(0, 0))]));
    await DomWait.untilAsync("no change holds the caret", () => Object.isNull(editor.currentIndex()));
  });

  it("draws the current change's character highlights at least 1.2:1 against its stronger line tint on both sides in Light and Dark, where the plain highlight falls near 1:1 in Light", async () => {
    const root: HTMLElement = document.documentElement;
    onTestFinished(() => root.removeAttribute(ThemeMode.attribute));
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });
    view.view(1).select(new List<TextSelection>([new TextSelection(new TextPosition(1, 0))]));
    await DomWait.untilAsync("the first change takes the caret", () => view.fixture.componentInstance.currentIndex() === 0);
    await view.stableAsync();
    const ratios: number[] = [];
    for (const mode of [ThemeMode.light, ThemeMode.dark]) {
      root.setAttribute(ThemeMode.attribute, mode);
      ratios.push(view.changeContrast(0, 0, Resources.removedCurrent), view.changeContrast(1, 0, Resources.addedCurrent));
    }
    root.setAttribute(ThemeMode.attribute, ThemeMode.light);
    const plain: readonly number[] = [view.tokenContrast(0, Resources.removedChange, Resources.removedCurrent), view.tokenContrast(1, Resources.addedChange, Resources.addedCurrent)];

    expect([ratios.map(t => t >= 1.2), plain.map(t => t < 1.1)]).toEqual([[true, true, true, true], [true, true]]);
  });

  it("shows the actions inline on each change's first row, a removed line's for a change that removes any, and emits a click with its change", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.Inline, null, undefined, { [DiffInputs.actions]: ACTIONS });
    const clicks: DiffActionEvent[] = [];
    view.fixture.componentInstance.action.subscribe(t => clicks.push(t));

    expect(view.actionLabels(0)).toEqual([[], ["Stage change", "Revert change"], [], [], ["Stage change", "Revert change"], [], [], ["Revert change"]]);
    view.action(0, 1, 1).click();
    view.action(0, 7, 0).click();

    expect(clicks.map(t => [t.change.index, t.action])).toEqual([[0, REVERT], [2, REVERT]]);
  });

  it("heads each side with its label, its removed or added line count and editable where it takes edits, 2rem tall above its pane, one header inline, and none when not asked", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.headers]: true });
    const sideBySide: readonly unknown[] = [view.headers(), view.headerBoxes()];
    const inline: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.Inline, null, undefined, { [DiffInputs.headers]: true, [DiffInputs.readOnly]: true });
    const oneHeader: readonly unknown[] = [inline.headers(), inline.headerBoxes()];
    const plain: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide);

    expect([sideBySide, oneHeader, plain.headers(), PageStyle.rem(plain.pane(0).getBoundingClientRect().top - plain.host.getBoundingClientRect().top)]).toEqual([
      [[["Original", "−2"], ["Modified", "+2", "editable"]], [[0, 2, 0, 0, 0], [0, 2, 0, 0, 0]]],
      [[["Modified", "−2", "+2"]], [[0, 2, 0, 0, 0]]],
      [], 0]);
  });
});
