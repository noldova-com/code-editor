/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextDocument, TextEdit, TextRange } from "@noldova/code.editor";
import { DiffSide, DocumentDiff } from "@noldova/code.editor.diff";
import { List } from "@noldova/context.collections";
import { describe, expect, it, onTestFinished } from "vitest";
import { userEvent } from "vitest/browser";

import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffAction } from "../../../../src/app/models/diff-action.ts";
import type { DiffActionEvent } from "../../../../src/app/models/diff-action-event.ts";
import { Resources } from "../../../../src/resources.ts";
import { DiffInputs } from "../../../fixtures/diff-inputs.fixture.ts";
import { DiffPresses } from "../../../fixtures/diff-presses.fixture.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { ListedActions } from "../../../fixtures/listed-actions.fixture.ts";
import { OneSideCase } from "../../../fixtures/one-side-case.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { ThemeMode } from "../../../fixtures/theme-mode.fixture.ts";

const STAGE: DiffAction = new DiffAction("stage", "add", "Stage change");
const REVERT: DiffAction = new DiffAction("revert", "undo", "Revert change");

const CASES: readonly OneSideCase[] = [
  new OneSideCase("an added file with a blank line, ending in a newline", "", "a\nb\n\nd\ne\n", DiffSide.Original, ["1|+", "2|+", "3|+", "4|+", "5|+", "6|"],
    ["Modified", "+5", "editable"], "Change 1 of 1, 5 lines added"),
  new OneSideCase("an added file with a blank line and no newline at its end", "", "a\nb\n\nd\ne", DiffSide.Original, ["1|+", "2|+", "3|+", "4|+", "5|+"],
    ["Modified", "+5", "editable"], "Change 1 of 1, 5 lines added"),
  new OneSideCase("a deleted file with a blank line, ending in a newline", "a\nb\n\nd\ne\nf\n", "", DiffSide.Modified, ["1|-", "2|-", "3|-", "4|-", "5|-", "6|-", "7|"],
    ["Original", "−6"], "Change 1 of 1, 6 lines removed"),
  new OneSideCase("a deleted file with a blank line and no newline at its end", "a\nb\n\nd\ne\nf", "", DiffSide.Modified, ["1|-", "2|-", "3|-", "4|-", "5|-", "6|-"],
    ["Original", "−6"], "Change 1 of 1, 6 lines removed")
];

const LAYOUTS: readonly DiffLayout[] = [DiffLayout.SideBySide, DiffLayout.Inline, DiffLayout.Automatic];

describe("DiffEditorComponent with a missing side", () => {
  it.each(CASES.flatMap(t => LAYOUTS.map(layout => t.in(layout))))(
    "shows $name in the $layout layout as its own side alone: one pane as wide as the view, one 3.25rem number column, every line of the file marked in the gutter and none with a background, no row from the missing side, one header with its count only, and a change named by that count",
    async ({ original, modified, missing, numbers, header, status, layout }) => {
      const view: DiffFixture = await DiffFixture.renderAsync(original, modified, layout, null, undefined, { [DiffInputs.headers]: true }, missing);
      const host: DOMRect = view.host.getBoundingClientRect();
      const pane: DOMRect = view.pane(0).getBoundingClientRect();
      const gutter: DOMRect = view.one(view.pane(0), DiffSelectors.gutter).getBoundingClientRect();
      const cells: readonly HTMLElement[] = view.all(view.pane(0), DiffSelectors.number);
      const lines: readonly HTMLElement[] = view.all(view.pane(0), DiffSelectors.line);
      const firstCell: number = cells[0]?.getBoundingClientRect().right ?? Number.NaN;
      const firstLine: number = lines[0]?.getBoundingClientRect().left ?? Number.NaN;
      const measured: readonly unknown[] = [view.all(view.host, DiffSelectors.pane).length, PageStyle.rem(pane.width - host.width), PageStyle.rem(gutter.width),
        cells.length, cells.every(t => PageStyle.rem(t.getBoundingClientRect().right - firstCell) === 0),
        lines.every(t => PageStyle.rem(t.getBoundingClientRect().left - firstLine) === 0), view.numbers(0), view.all(view.pane(0), DiffSelectors.paint).length, view.headers(), view.headerBoxes(),
        view.fixture.componentInstance.inline()];
      view.view(0).focus();
      await userEvent.keyboard(DiffPresses.nextChange);

      expect([...measured, view.status]).toEqual([1, 0, 3.25, numbers.length, true, true, numbers, 0, [header], [[0, 1.625, 0, 0, 0]], false, status]);
    });

  it.each(CASES.filter((_, index) => index % 2 === 1))(
    "shows the actions of $name in the strip at the start of its own gutter, its header's label after the strip, and emits a click with its change", async ({ original, modified, missing }) => {
      const view: DiffFixture = await DiffFixture.renderAsync(original, modified, DiffLayout.SideBySide, null, undefined,
        { [DiffInputs.headers]: true, [DiffInputs.actions]: new ListedActions([STAGE, REVERT]) }, missing);
      const clicks: DiffActionEvent[] = [];
      view.fixture.componentInstance.action.subscribe(t => clicks.push(t));
      const labels: readonly (readonly string[])[] = view.actionLabels(0);
      const measured: readonly unknown[] = [labels[0], labels.slice(1).every(t => t.length === 0), view.strips(0)[0], view.headerStarts()[0]?.[0]];
      view.action(0, 0, 1).click();

      expect([...measured, clicks.map(t => [t.change.index, t.action])]).toEqual([["Stage change", "Revert change"], true, [0, 3.25], 0, [[0, REVERT]]]);
    });

  it.each([ThemeMode.light, ThemeMode.dark])("draws a file on one side, its change current or not, with no background on its lines, only the edge stripe on each, in %s", async mode => {
    const root: HTMLElement = document.documentElement;
    onTestFinished(() => root.removeAttribute(ThemeMode.attribute));
    root.setAttribute(ThemeMode.attribute, mode);
    for (const { original, modified, missing, numbers } of CASES) {
      const view: DiffFixture = await DiffFixture.renderAsync(original, modified, DiffLayout.SideBySide, null, undefined, { [DiffInputs.headers]: true }, missing);
      const stripe: string = PageStyle.paintOf(missing === DiffSide.Original ? Resources.addedEdge : Resources.removedEdge, view.pane(0));
      const looks = (): readonly unknown[] => [view.all(view.pane(0), DiffSelectors.paint).length + view.all(view.pane(0), DiffSelectors.change).length, numbers.map((_, row) => view.edge(0, row)?.color ?? null)];
      const before: readonly unknown[] = looks();
      view.view(0).focus();
      await userEvent.keyboard(DiffPresses.nextChange);
      await view.stableAsync();
      const look: readonly unknown[] = [0, numbers.map(t => t.endsWith("|") ? null : stripe)];

      expect([before, view.fixture.componentInstance.currentIndex(), looks()]).toEqual([look, 0, look]);
      view.fixture.destroy();
    }
  });

  it.each([DiffLayout.SideBySide, DiffLayout.Inline].flatMap(layout => ["a\nkey b", "a\nkey b\n"].flatMap(text => [DiffSide.Original, DiffSide.Modified].map(side => ({ layout, text, side })))))(
    "draws no background on lines or characters while the $side one of two texts is empty, the other being $text, and draws both once it has text, in the $layout layout", async ({ layout, text, side }) => {
      const view: DiffFixture = await DiffFixture.renderAsync(side === DiffSide.Original ? "" : text, side === DiffSide.Modified ? "" : text, layout);
      const document: TextDocument = side === DiffSide.Original ? view.diff.original : view.diff.modified;
      const backgrounds = (): readonly boolean[] => [DiffSelectors.paint, DiffSelectors.change].map(t => view.all(view.host, t).length > 0);
      const shown: (readonly boolean[])[] = [backgrounds()];
      const edits: readonly TextEdit[] = [new TextEdit(TextRange.of(0, 0, 0, 0), "a\nkey c"), new TextEdit(TextRange.of(0, 0, 1, 5), "")];
      for (const edit of edits) {
        document.apply(new List<TextEdit>([edit]));
        await view.diff.settledAsync();
        await view.stableAsync();
        shown.push(backgrounds());
      }

      expect([shown, view.diff.changes.any()]).toEqual([[[false, false], [true, true], [false, false]], true]);
    });

  it("shows both sides again for a diff of two texts given in place of one with a missing side, and one header per side with its own count", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("", "a\nb", DiffLayout.SideBySide, null, undefined, { [DiffInputs.headers]: true }, DiffSide.Original);
    const one: readonly unknown[] = [view.panes, view.headers(), view.host.classList.contains(Resources.inlineClass)];
    using both: DocumentDiff = new DocumentDiff(TextDocument.fromText(""), TextDocument.fromText("a\nb"));
    await both.settledAsync();
    view.fixture.componentRef.setInput(DiffInputs.diff, both);
    await view.stableAsync();

    expect([one, [view.panes, view.headers(), view.host.classList.contains(Resources.inlineClass)]]).toEqual([
      [1, [["Modified", "+2", "editable"]], true],
      [2, [["Original", "−1"], ["Modified", "+2", "editable"]], false]]);
  });
});
