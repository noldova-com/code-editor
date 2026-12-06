/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextPosition, TextSelection } from "@noldova/code.editor";
import { CodeGutterAction, CodeGutterActionEvent, CodeGutterMarker } from "@noldova/code.editor.angular";
import { List } from "@noldova/context.collections";
import { describe, expect, it, onTestFinished } from "vitest";

import type { DiffEditorComponent } from "../../../../src/app/components/diff-editor/diff-editor.component.ts";
import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffAction } from "../../../../src/app/models/diff-action.ts";
import type { DiffActionEvent } from "../../../../src/app/models/diff-action-event.ts";
import { Resources } from "../../../../src/resources.ts";
import { DiffInputs } from "../../../fixtures/diff-inputs.fixture.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { ListedActions } from "../../../fixtures/listed-actions.fixture.ts";
import { OutlineBox } from "../../../fixtures/outline-box.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { RowKind } from "../../../fixtures/row-kind.fixture.ts";
import { ThemeMode } from "../../../fixtures/theme-mode.fixture.ts";

const ORIGINAL: string = "a\nb\nc\nd\ne\nf";
const MODIFIED: string = "a\nB\nc\nnew\nd\ne";
const STAGE: DiffAction = new DiffAction("stage", "add", "Stage change");
const REVERT: DiffAction = new DiffAction("revert", "undo", "Revert change");
const ACTIONS: ListedActions = new ListedActions([STAGE, REVERT]).given(2, [REVERT]);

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

  it("emits no action for a click on a marker it didn't draw or an action the change wasn't given", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });
    const editor: DiffEditorComponent = view.fixture.componentInstance;
    const clicks: DiffActionEvent[] = [];
    editor.action.subscribe(t => clicks.push(t));
    const drawn: CodeGutterMarker = view.view(1).decorations().selectMany(t => t.markersIn(0, 6)).where(t => !Object.isNull(t.actions)).first();
    view.view(1).gutterAction.emit(new CodeGutterActionEvent(new CodeGutterMarker(drawn.line, drawn.text, drawn.color), STAGE));
    view.view(1).gutterAction.emit(new CodeGutterActionEvent(drawn, new CodeGutterAction("other", "add", "Other")));
    view.view(1).gutterAction.emit(new CodeGutterActionEvent(drawn, STAGE));

    expect(clicks.map(t => [t.change.index, t.action])).toEqual([[0, STAGE]]);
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

  it("outlines the current change's lines on both sides in the kit's accent, in Light and Dark, and no other change's", async () => {
    const root: HTMLElement = document.documentElement;
    onTestFinished(() => root.removeAttribute(ThemeMode.attribute));
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc\nd", "a\nB\nC\nd\ne", DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });
    const before: readonly OutlineBox[] = [...view.outlines(0), ...view.outlines(1)];
    view.view(1).select(new List<TextSelection>([new TextSelection(new TextPosition(1, 0))]));
    await DomWait.untilAsync("the first change takes the caret", () => view.fixture.componentInstance.currentIndex() === 0);
    await view.stableAsync();
    const line: number = PageStyle.rem(Number.parseFloat(getComputedStyle(view.pane(1)).getPropertyValue("--nol-border-width")));
    const drawn: unknown[] = [];
    const accents: string[] = [];
    for (const mode of [ThemeMode.light, ThemeMode.dark]) {
      root.setAttribute(ThemeMode.attribute, mode);
      const accent: string = PageStyle.paintOf(Resources.currentOutline, view.pane(1));
      accents.push(accent);
      drawn.push([...view.outlines(0), ...view.outlines(1)], accent);
    }

    expect([before, line > 0, accents[0] === accents[1]]).toEqual([[], true, false]);
    expect(drawn).toEqual(accents.flatMap(t => [[...OutlineBox.run(line, t, 2), ...OutlineBox.run(line, t, 2)], t]));
  });

  it("shows a change's actions on its first row while the pointer is on any row of the change, on either side and its text included, and hides them on a row outside it", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc\nd", "a\nB\nC\nd", DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });

    expect([await view.hoverAsync(1, 2), await view.hoverAsync(1, 3), await view.hoverAsync(1, 1), await view.hoverAsync(1, 0), await view.hoverAsync(1, 2, DiffSelectors.line),
      await view.hoverAsync(0, 2, DiffSelectors.line), await view.hoverAsync(0, 3, DiffSelectors.line), await view.hoverAsync(0, 1, DiffSelectors.lineNumber)])
      .toEqual(["1", "0", "1", "0", "1", "1", "0", "1"]);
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
