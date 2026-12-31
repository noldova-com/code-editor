/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { EditKind, TextDocument, TextEditing, TextPosition, TextSelection, UndoHistory } from "@noldova/code.editor";
import { CodeGutterAction, CodeGutterActionEvent, CodeGutterMarker } from "@noldova/code.editor.angular";
import { DiffSide, DocumentDiff } from "@noldova/code.editor.diff";
import { List } from "@noldova/context.collections";
import { describe, expect, it, onTestFinished } from "vitest";

import type { DiffEditorComponent } from "../../../../src/app/components/diff-editor/diff-editor.component.ts";
import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffAction } from "../../../../src/app/models/diff-action.ts";
import type { DiffActionEvent } from "../../../../src/app/models/diff-action-event.ts";
import { Resources } from "../../../../src/resources.ts";
import type { ActionBox } from "../../../fixtures/action-box.fixture.ts";
import { DiffInputs } from "../../../fixtures/diff-inputs.fixture.ts";
import { DiffValues } from "../../../fixtures/diff-values.fixture.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { ListedActions } from "../../../fixtures/listed-actions.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { RowKind } from "../../../fixtures/row-kind.fixture.ts";
import { StripMark } from "../../../fixtures/strip-mark.fixture.ts";
import { StyleColor } from "../../../fixtures/style-color.fixture.ts";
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
      [[], ["Stage change", "Revert change"], [], ["Stage change", "Revert change"], [], [], ["Revert change"]], strips.map(() => [0, 3.25])]);
    expect([clicked, plain.all(plain.host, DiffSelectors.strip).length]).toEqual([[[1, STAGE], [2, REVERT]], 0]);
  });

  it("draws each action as the kit's compact tab action, 1.25rem square inside its 1.25rem row and inside the strip, 0.25rem apart, the pointer reaching it at the first and last pixel of each edge's middle", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });
    const boxes: readonly ActionBox[] = view.actionBoxes(1, 1);
    const [first, second] = boxes;
    const gap: number = 3.25 - (first?.start ?? 0) - (first?.width ?? 0) - (second?.width ?? 0) - (second?.end ?? 0);

    expect(view.actions(1, 1).map(t => t.classList.contains("nol-icon-button-compact"))).toEqual([true, true]);
    for (const box of boxes) {
      expect([box.width, box.height]).toEqual([1.25, 1.25]);
      expect(box.insets.every(t => t >= -0.001)).toBe(true);
    }
    expect(Math.abs(gap - 0.25)).toBeLessThan(0.01);
    expect(view.actionEdgesHit(1, 1)).toEqual(Array.from({ length: 8 }, () => DiffValues.hitAction));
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

  it("keeps the caret's change the current one when an edit above it is made or undone from outside, and stays with the side the caret is on", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide);
    const editor: DiffEditorComponent = view.fixture.componentInstance;
    const history: UndoHistory = new UndoHistory(view.diff.modified);
    const currentAsync = async (): Promise<number | null> => {
      await view.diff.settledAsync();
      await view.stableAsync();

      return editor.currentIndex();
    };
    const insert = (): void => {
      history.apply(TextEditing.insert(new List<TextSelection>([new TextSelection(new TextPosition(0, 0))]), "x\ny\n", EditKind.Other, 0));
    };
    insert();
    const without: number | null = await currentAsync();
    history.undo();
    view.view(1).select(new List<TextSelection>([new TextSelection(new TextPosition(3, 0))]));
    const before: number | null = await currentAsync();
    insert();
    const inserted: readonly unknown[] = [await currentAsync(), view.view(1).caret().line];
    history.undo();
    const undone: readonly unknown[] = [await currentAsync(), view.view(1).caret().line];
    view.view(0).select(new List<TextSelection>([new TextSelection(new TextPosition(1, 0))]));
    const original: number | null = await currentAsync();
    insert();

    expect([without, before, inserted, undone, original, await currentAsync()]).toEqual([null, 1, [2, 5], [1, 3], 0, 1]);
  });

  it("takes the change of the last caret for the current one when there are several", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide);
    const currentAt = (...lines: readonly number[]): number | null => {
      view.view(1).select(new List<TextSelection>(lines.map(t => new TextSelection(new TextPosition(t, 0)))));

      return view.fixture.componentInstance.currentIndex();
    };

    expect([currentAt(1, 3), currentAt(0, 3), currentAt(1, 0), currentAt(0, 1)]).toEqual([1, 1, 0, 0]);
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

  it("draws the current change's word highlights at least 1.2:1 against its stronger line tint on both sides in Light and Dark, where the plain highlight falls near 1:1 in Light", async () => {
    const root: HTMLElement = document.documentElement;
    onTestFinished(() => root.removeAttribute(ThemeMode.attribute));
    const view: DiffFixture = await DiffFixture.renderAsync("a\nkey b\nc", "a\nkey B\nc", DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });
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

  it("marks the current change's rows in the strip only, with accent edges over an 8% accent fill, in Light and Dark, and no other change's rows nor the text", async () => {
    const root: HTMLElement = document.documentElement;
    onTestFinished(() => root.removeAttribute(ThemeMode.attribute));
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc\nd", "a\nB\nC\nd\ne", DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });
    const before: readonly string[] = view.stripMarks(1).map(t => t.edge);
    view.view(1).select(new List<TextSelection>([new TextSelection(new TextPosition(1, 0))]));
    await DomWait.untilAsync("the first change takes the caret", () => view.fixture.componentInstance.currentIndex() === 0);
    await view.stableAsync();
    const edge: number = PageStyle.rem(2 * Number.parseFloat(getComputedStyle(view.pane(1)).getPropertyValue("--nol-border-width")));
    const clear: string = PageStyle.paintOf("transparent", view.pane(1));
    const drawn: unknown[] = [];
    const expected: unknown[] = [];
    for (const mode of [ThemeMode.light, ThemeMode.dark]) {
      root.setAttribute(ThemeMode.attribute, mode);
      const marked: StripMark = new StripMark(edge, edge, PageStyle.paintOf("var(--nol-accent)", view.pane(1)),
        PageStyle.paintOf("color-mix(in srgb, var(--nol-accent) 8%, transparent)", view.pane(1)));
      const plain: StripMark = new StripMark(edge, edge, clear, clear);
      drawn.push(view.stripMarks(1), view.stripMarks(0).length);
      expected.push([plain, marked, marked, plain, plain], 0);
    }

    expect([before, edge > 0]).toEqual([[clear, clear, clear, clear, clear], true]);
    expect(drawn).toEqual(expected);
  });

  it("shows a change's actions on its first row while the pointer is on any row of the change, on either side and its text included, and hides them on a row outside it", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc\nd", "a\nB\nC\nd", DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });

    expect([await view.hoverAsync(1, 2), await view.hoverAsync(1, 3), await view.hoverAsync(1, 1), await view.hoverAsync(1, 0), await view.hoverAsync(1, 2, DiffSelectors.line),
      await view.hoverAsync(0, 2, DiffSelectors.line), await view.hoverAsync(0, 3, DiffSelectors.line), await view.hoverAsync(0, 1, DiffSelectors.lineNumber)])
      .toEqual(["1", "0", "1", "0", "1", "1", "0", "1"]);
  });

  it("takes a change's blank rows at its start, in its middle and at its end into its actions: the buttons on its first blank row, shown by the pointer on any of its rows on either side, and the strip marked without a gap", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\ngone();\nlost();\nuse(name);\nold();\nread(file);\nlast();\nleft();\nz", "a\nuse(name, 2);\nread(file, 2);\nz", DiffLayout.SideBySide, null, undefined, { [DiffInputs.actions]: ACTIONS });
    const sections: readonly unknown[] = view.diff.changes.selectMany(t => t.sections).select(t => [t.originalStart, t.originalEnd, t.modifiedStart, t.modifiedEnd]).toArray();
    const labels: readonly unknown[] = view.actionLabels(1);
    const shown: string[] = [];
    for (const row of [1, 2, 3, 4, 5, 6, 7])
      shown.push(await view.hoverAsync(1, row), await view.hoverAsync(0, row));
    view.view(1).select(new List<TextSelection>([new TextSelection(new TextPosition(1, 0))]));
    await DomWait.untilAsync("the change takes the caret", () => view.fixture.componentInstance.currentIndex() === 0);
    await view.stableAsync();
    const clear: string = PageStyle.paintOf("transparent", view.pane(1));

    expect([sections, labels]).toEqual([[[1, 3, 1, 1], [3, 5, 1, 2], [5, 8, 2, 3]],
      [[], ["Stage change", "Revert change"], [], [], [], [], [], [], []]]);
    expect(shown).toEqual(shown.map(() => "1"));
    expect(view.stripMarks(1).map(t => t.edge !== clear)).toEqual([false, true, true, true, true, true, true, true, false]);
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

  it("heads each side with its label, its removed or added line count and editable where it takes edits, a row tall above its pane, one header inline, and none when not asked", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.headers]: true });
    const sideBySide: readonly unknown[] = [view.headers(), view.headerBoxes()];
    const inline: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.Inline, null, undefined, { [DiffInputs.headers]: true, [DiffInputs.readOnly]: true });
    const oneHeader: readonly unknown[] = [inline.headers(), inline.headerBoxes()];
    const plain: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide);

    expect([sideBySide, oneHeader, plain.headers(), PageStyle.rem(plain.pane(0).getBoundingClientRect().top - plain.host.getBoundingClientRect().top)]).toEqual([
      [[["Original", "−2"], ["Modified", "+2", "editable"]], [[0, 1.563, 0, 0, 0], [0, 1.563, 0, 0, 0]]],
      [[["Modified", "−2", "+2"]], [[0, 1.563, 0, 0, 0]]],
      [], 0]);
  });

  it.each([16, 22])("makes a header 1.5rem tall above its edge and cuts nothing of its text, with a root text of %ipx", async root => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.headers]: true });
    document.documentElement.style.fontSize = `${root}px`;
    try {
      const headers: readonly HTMLElement[] = view.all(view.host, DiffSelectors.header);
      const labels: readonly HTMLElement[] = view.all(view.host, `${DiffSelectors.header} > span`);

      expect(headers.map(t => t.clientHeight)).toEqual([1.5 * root, 1.5 * root]);
      expect(headers.filter(t => t.scrollHeight > t.clientHeight)).toEqual([]);
      expect(labels.length).toBe(5);
      expect(labels.filter(t => t.scrollHeight > t.clientHeight && getComputedStyle(t).overflow === "hidden")).toEqual([]);
    } finally {
      document.documentElement.style.removeProperty("font-size");
    }
  });

  it.each([
    [DiffLayout.SideBySide, [["Original"], ["Modified", "editable"]], [["Original", "\u22121"], ["Modified", "+2", "editable"]]],
    [DiffLayout.Inline, [["Modified", "editable"]], [["Modified", "\u22121", "+2", "editable"]]]
  ] as const)("counts no lines in the %s headers while no line changed, and both sides' as soon as one did", async (layout, equal, changed) => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb", "a\nb", layout, null, undefined, { [DiffInputs.headers]: true });
    const before: readonly unknown[] = view.headers();
    using other: DocumentDiff = new DocumentDiff(TextDocument.fromText("a\nb"), TextDocument.fromText("a\nc\nd"));
    await other.settledAsync();
    view.fixture.componentRef.setInput(DiffInputs.diff, other);
    await view.stableAsync();

    expect([before, view.headers()]).toEqual([equal, changed]);
  });

  it.each([
    [DiffLayout.SideBySide, [["Original", "\u22120"], ["Modified", "+1", "editable"]], [["Original", "\u22121"], ["Modified", "+0", "editable"]]],
    [DiffLayout.Inline, [["Modified", "\u22120", "+1", "editable"]], [["Modified", "\u22121", "+0", "editable"]]]
  ] as const)("keeps the zero beside the other count in the %s headers when lines were only added or only removed", async (layout, added, removed) => {
    const insertion: DiffFixture = await DiffFixture.renderAsync("a\nb", "a\nc\nb", layout, null, undefined, { [DiffInputs.headers]: true });
    const deletion: DiffFixture = await DiffFixture.renderAsync("a\nc\nb", "a\nb", layout, null, undefined, { [DiffInputs.headers]: true });

    expect([insertion.headers(), deletion.headers()]).toEqual([added, removed]);
  });

  it.each([DiffLayout.SideBySide, DiffLayout.Inline])("shows no count in the one header of an empty file that was added or deleted, in the %s layout", async layout => {
    const added: DiffFixture = await DiffFixture.renderAsync("", "", layout, null, undefined, { [DiffInputs.headers]: true }, DiffSide.Original);
    const deleted: DiffFixture = await DiffFixture.renderAsync("", "", layout, null, undefined, { [DiffInputs.headers]: true }, DiffSide.Modified);

    expect([added.headers(), deleted.headers()]).toEqual([[["Modified", "editable"]], [["Original"]]]);
  });

  it("makes both headers higher when their text's line is higher than a row, with the panes right below them", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.headers]: true });
    view.host.style.lineHeight = "3rem";
    await view.stableAsync();

    expect(view.headerBoxes()).toEqual([[0, 3.063, 0, 0, 0], [0, 3.063, 0, 0, 0]]);
  });

  it("draws every row of both sides 1.25rem tall in the kit's code size, its number cell 3.25rem wide with the number 0.75rem from its end", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide);
    const code: string = getComputedStyle(view.host).getPropertyValue("--nol-text-code").trim();
    const probe: HTMLSpanElement = document.createElement("span");
    probe.style.fontSize = code;
    view.host.append(probe);
    const size: string = getComputedStyle(probe).fontSize;
    probe.remove();
    const rows: readonly number[] = [0, 1].flatMap(side => view.all(view.pane(side), DiffSelectors.line).map(t => PageStyle.rem(t.getBoundingClientRect().height)));
    const gutter: DOMRect = view.all(view.pane(0), ".nol-code-editor-gutter")[0]?.getBoundingClientRect() ?? new DOMRect();
    const number: DOMRect = view.all(view.pane(0), ".nol-code-editor-number")[0]?.getBoundingClientRect() ?? new DOMRect();

    expect([rows.every(t => t === 1.25), rows.length > 0, getComputedStyle(view.all(view.pane(0), DiffSelectors.line)[0] ?? view.host).fontSize, PageStyle.rem(gutter.width),
      PageStyle.rem(gutter.right - number.right)]).toEqual([true, true, size, 3.25, 0.75]);
  });

  it("starts each header's label at its side's code column, after the action strip where there is one, puts each next part 0.5rem after the last, unfilled, in regular weight, the label in the text color and the counts in the line numbers' colors", async () => {
    const root: HTMLElement = document.documentElement;
    onTestFinished(() => root.removeAttribute(ThemeMode.attribute));
    const plain: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined, { [DiffInputs.headers]: true });
    const plainStarts: readonly (readonly number[])[] = plain.headerStarts();
    const view: DiffFixture = await DiffFixture.renderAsync(ORIGINAL, MODIFIED, DiffLayout.SideBySide, null, undefined,
      { [DiffInputs.headers]: true, [DiffInputs.actions]: ACTIONS });
    for (const mode of [ThemeMode.light, ThemeMode.dark]) {
      root.setAttribute(ThemeMode.attribute, mode);
      const strip: number = PageStyle.rem(view.all(view.pane(1), DiffSelectors.strip)[0]?.getBoundingClientRect().width ?? 0);
      const text: string = PageStyle.colorOf(StyleColor.Text, "var(--nol-text)", view.host);
      const muted: string = PageStyle.colorOf(StyleColor.Text, "var(--nol-text-muted)", view.host);
      const removed: string = PageStyle.colorOf(StyleColor.Text, Resources.removedColor, view.host);
      const added: string = PageStyle.colorOf(StyleColor.Text, Resources.addedNumber, view.host);
      const clear: string = PageStyle.paintOf("transparent", view.host);
      const weight: string = "400";

      expect([strip, view.headerStarts(), plainStarts, view.headerPaints()]).toEqual([3.25, [[0, 0.5], [0, 0.5, 0.5]], [[0, 0.5], [0, 0.5, 0.5]], [
        [clear, `${text} ${weight}`, `${removed} ${weight}`],
        [clear, `${text} ${weight}`, `${added} ${weight}`, `${muted} ${weight}`]]]);
    }
  });
});
