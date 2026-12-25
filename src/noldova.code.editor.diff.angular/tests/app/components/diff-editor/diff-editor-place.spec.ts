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
import { describe, expect, it } from "vitest";

import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import type { DiffPlace } from "../../../../src/app/models/diff-place.ts";
import { DiffEditorSettings } from "../../../../src/app/services/diff-editor-settings.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { HeldRunner } from "../../../fixtures/held-runner.fixture.ts";
import { OtherLook } from "../../../fixtures/other-look.fixture.ts";
import { RowKind } from "../../../fixtures/row-kind.fixture.ts";
import { SeenFrames } from "../../../fixtures/seen-frames.fixture.ts";
import { WrappedSides } from "../../../fixtures/wrapped-sides.fixture.ts";

const LONG: string = WrappedSides.words;
const LINES: readonly string[] = Array.from({ length: 160 }, (_, i) => `line ${i} ${LONG}`);
const GONE: readonly string[] = Array.from({ length: 30 }, (_, i) => `gone ${i} ${LONG}`);
const BEFORE: string = [...LINES.slice(0, 40), ...GONE, ...LINES.slice(40)].join("\n");
const AFTER: string = LINES.map((t, i) => i === 100 ? `new ${LONG}\n${t}` : t).join("\n");
const EDITED: string = LINES.map((t, i) => i === 60 ? `${t} edited` : t).join("\n");
const LOOKS: readonly OtherLook[] = [
  new OtherLook("the same look", false, "40rem", ""),
  new OtherLook("wrapped lines", true, "40rem", ""),
  new OtherLook("a larger font", false, "40rem", "1.25rem"),
  new OtherLook("a narrower view with wrapped lines in a smaller font", true, "28rem", "0.625rem")
];

describe("DiffEditorComponent's place", () => {
  const whole = (): void => DiffFixture.useSettings({ [DiffEditorSettings.minimumHiddenLines.id]: 100_000 });
  const tops = (view: DiffFixture): readonly string[] => WrappedSides.topTexts(view).map(t => t.split(" ").slice(0, 2).join(" "));
  const positions = (view: DiffFixture): number => new Set(WrappedSides.scrollers(view).map(t => Math.round(t.scrollTop))).size;
  const leftAt = async (view: DiffFixture, row: number): Promise<DiffPlace | null> => {
    await WrappedSides.settledAsync(view);
    await WrappedSides.scrollToRowAsync(view, row);
    const place: DiffPlace | null = view.fixture.componentInstance.place();
    view.fixture.destroy();

    return place;
  };
  const openAt = async (diff: DocumentDiff, layout: DiffLayout, startPlace: DiffPlace | null, inputs: Readonly<Record<string, unknown>> = {}): Promise<DiffFixture> =>
    await DiffFixture.openAsync(diff, layout, null, { ...inputs, startPlace });
  const settledDiff = async (original: string, modified: string, missing: DiffSide | null = null): Promise<DocumentDiff> => {
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText(original), TextDocument.fromText(modified), undefined, undefined, missing);
    await diff.settledAsync();

    return diff;
  };

  it.each(LOOKS)("opens at the line it was left at from its first frame on, on both sides, with $name", async ({ wrap, width, fontSize }) => {
    whole();
    const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(BEFORE, AFTER, DiffLayout.SideBySide), 90);
    const diff: DocumentDiff = await settledDiff(BEFORE, AFTER);
    document.documentElement.style.setProperty("--nol-code-editor-font-size", fontSize);
    const frames: SeenFrames = new SeenFrames();
    const view: DiffFixture = await openAt(diff, DiffLayout.SideBySide, place, { wrap });
    view.host.style.width = width;
    await WrappedSides.settledAsync(view);
    const shown: readonly string[] = tops(view);
    const seen: readonly string[] = await frames.endAsync();
    document.documentElement.style.removeProperty("--nol-code-editor-font-size");

    expect(shown).toEqual(["line 60", "line 60"]);
    expect(seen).toEqual(["line 60 | line 60"]);
    expect([WrappedSides.uneven(view), positions(view)]).toEqual([[], 1]);
  });

  it("opens among removed lines, beside the other side's blank rows, wrapped or not", async () => {
    whole();
    const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(BEFORE, AFTER, DiffLayout.SideBySide), 50);
    const shown: (readonly string[])[] = [];
    for (const wrap of [false, true]) {
      const view: DiffFixture = await openAt(await settledDiff(BEFORE, AFTER), DiffLayout.SideBySide, place, { wrap });
      await WrappedSides.settledAsync(view);
      shown.push([...tops(view), ...WrappedSides.uneven(view), String(positions(view))]);
      view.fixture.destroy();
    }

    expect(shown).toEqual([["gone 10", "", "1"], ["gone 10", "", "1"]]);
  });

  it.each([DiffLayout.Inline, DiffLayout.Automatic])("opens in one column at the removed line it was left at in layout %s", async layout => {
    whole();
    const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(BEFORE, AFTER, layout), 50);
    const frames: SeenFrames = new SeenFrames();
    const view: DiffFixture = await openAt(await settledDiff(BEFORE, AFTER), layout, place);
    await WrappedSides.settledAsync(view);

    expect(view.fixture.componentInstance.inline()).toBe(true);
    expect(tops(view)).toEqual(["gone 10"]);
    expect(await frames.endAsync()).toEqual(["gone 10"]);
  });

  it("shows the same line when it was left in one column and opens side by side, and the other way round", async () => {
    whole();
    const shown: (readonly string[])[] = [];
    for (const [from, to] of [[DiffLayout.Inline, DiffLayout.SideBySide], [DiffLayout.SideBySide, DiffLayout.Inline]] as const) {
      const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(BEFORE, AFTER, from), 90);
      const view: DiffFixture = await openAt(await settledDiff(BEFORE, AFTER), to, place);
      await WrappedSides.settledAsync(view);
      shown.push(tops(view));
      view.fixture.destroy();
    }

    expect(shown).toEqual([["line 60", "line 60"], ["line 60"]]);
  });

  it.each([DiffSide.Original, DiffSide.Modified])("opens the only side of a diff whose %s side is missing where it was left", async missing => {
    const [before, after]: readonly string[] = missing === DiffSide.Original ? ["", AFTER] : [AFTER, ""];
    const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(before ?? "", after ?? "", DiffLayout.SideBySide, null, undefined, {}, missing), 70);
    const view: DiffFixture = await openAt(await settledDiff(before ?? "", after ?? "", missing), DiffLayout.SideBySide, place);
    await WrappedSides.settledAsync(view);

    expect(tops(view)).toEqual(["line 70"]);
  });

  it("opens with the parts a person opened, at a line inside one, and has no place at its start with none open", async () => {
    const first: DiffFixture = await DiffFixture.renderAsync(LINES.join("\n"), EDITED, DiffLayout.SideBySide);
    const none: DiffPlace | null = first.fixture.componentInstance.place();
    first.click(0, 0);
    await WrappedSides.settledAsync(first);
    const opened: DiffPlace | null = first.fixture.componentInstance.place();
    const inside: DiffPlace | null = await leftAt(first, 20);
    const shown: (readonly string[])[] = [];
    for (const place of [none, opened, inside]) {
      const frames: SeenFrames = new SeenFrames();
      const view: DiffFixture = await openAt(await settledDiff(LINES.join("\n"), EDITED), DiffLayout.SideBySide, place);
      await WrappedSides.settledAsync(view);
      shown.push([...tops(view), ...await frames.endAsync()]);
      view.fixture.destroy();
    }

    expect(none).toBeNull();
    expect(shown.map(t => t.map(u => u.startsWith("Show") ? RowKind.Fold : u))).toEqual([
      [RowKind.Fold, RowKind.Fold, RowKind.Fold], ["line 0", "line 0", "line 0 | line 0"], ["line 20", "line 20", "line 20 | line 20"]]);
  });

  it("shows the line before the texts are compared and doesn't move when they are, telling the same place all along", async () => {
    whole();
    const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(BEFORE, AFTER, DiffLayout.SideBySide), 90);
    const runner: HeldRunner = new HeldRunner();
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText(BEFORE), TextDocument.fromText(AFTER), undefined, runner);
    const frames: SeenFrames = new SeenFrames();
    const view: DiffFixture = await openAt(diff, DiffLayout.SideBySide, place);
    await WrappedSides.settledAsync(view);
    const pending: DiffPlace | null = view.fixture.componentInstance.place();
    const before: readonly string[] = tops(view);
    runner.release();
    await diff.settledAsync();
    await WrappedSides.settledAsync(view);

    expect(pending).toBe(place);
    expect([before, tops(view)]).toEqual([["line 60", "line 60"], ["line 60", "line 60"]]);
    expect(await frames.endAsync()).toEqual(["line 60 | line 60"]);
    expect([WrappedSides.uneven(view), positions(view)]).toEqual([[], 1]);
  });

  it("opens at the start when a side has fewer lines or an open part is gone, before or after the texts are compared", async () => {
    const first: DiffFixture = await DiffFixture.renderAsync(LINES.join("\n"), EDITED, DiffLayout.SideBySide);
    first.click(0, 0);
    await WrappedSides.settledAsync(first);
    const place: DiffPlace | null = await leftAt(first, 50);
    const changed: string = [`first ${LONG}`, ...LINES.slice(1)].join("\n");
    const shown: (readonly unknown[])[] = [];
    for (const modified of [LINES.slice(0, 20).join("\n"), changed]) {
      const view: DiffFixture = await openAt(await settledDiff(LINES.join("\n"), modified), DiffLayout.SideBySide, place);
      await WrappedSides.settledAsync(view);
      shown.push([WrappedSides.scrollers(view).map(t => t.scrollTop), view.fixture.componentInstance.place()]);
      view.fixture.destroy();
    }
    const runner: HeldRunner = new HeldRunner();
    const late: DocumentDiff = new DocumentDiff(TextDocument.fromText(LINES.join("\n")), TextDocument.fromText(changed), undefined, runner);
    const view: DiffFixture = await openAt(late, DiffLayout.SideBySide, place);
    runner.release();
    await late.settledAsync();
    await WrappedSides.settledAsync(view);
    shown.push([WrappedSides.scrollers(view).map(t => t.scrollTop), view.fixture.componentInstance.place()]);

    expect(shown).toEqual([[[0, 0], null], [[0, 0], null], [[0, 0], null]]);
  });

  it("stays where a person scrolls or edits after it opened, and doesn't go back to its place in another layout", async () => {
    whole();
    const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(BEFORE, AFTER, DiffLayout.SideBySide), 90);
    const view: DiffFixture = await openAt(await settledDiff(BEFORE, AFTER), DiffLayout.Inline, place);
    await WrappedSides.settledAsync(view);
    await WrappedSides.scrollToRowAsync(view, 10);
    view.fixture.componentRef.setInput("layout", DiffLayout.SideBySide);
    await WrappedSides.settledAsync(view);
    const scrolled: readonly string[] = tops(view);
    view.fixture.destroy();
    const typed: DiffFixture = await openAt(await settledDiff(BEFORE, AFTER), DiffLayout.SideBySide, place);
    await WrappedSides.settledAsync(typed);
    typed.diff.modified.apply(new List<TextEdit>([new TextEdit(TextRange.of(70, 0, 70, 0), "typed ")]));
    await typed.diff.settledAsync();
    typed.fixture.componentRef.setInput("layout", DiffLayout.Inline);
    await WrappedSides.settledAsync(typed);

    expect([scrolled, tops(typed)]).toEqual([["line 0", "line 0"], ["line 0"]]);
  });

  it("keeps its place through a change of layout until a person scrolls, and lets either side lead then", async () => {
    whole();
    const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(BEFORE, AFTER, DiffLayout.SideBySide), 90);
    const view: DiffFixture = await openAt(await settledDiff(BEFORE, AFTER), DiffLayout.Inline, place);
    await WrappedSides.settledAsync(view);
    view.fixture.componentRef.setInput("layout", DiffLayout.SideBySide);
    await WrappedSides.settledAsync(view);
    const kept: readonly string[] = tops(view);
    WrappedSides.scrollInSteps(view, 0, 5, view.box(0, DiffSelectors.line, 0).height);
    await WrappedSides.settledAsync(view);

    expect([kept, tops(view), positions(view)]).toEqual([["line 60", "line 60"], ["line 65", "line 65"], 1]);
  });

  it("opens as far sideways as it was left, on both sides", async () => {
    whole();
    const first: DiffFixture = await DiffFixture.renderAsync(BEFORE, AFTER, DiffLayout.SideBySide);
    WrappedSides.scrollers(first).forEach(t => {
      t.scrollLeft = 120;
    });
    const place: DiffPlace | null = await leftAt(first, 90);
    const view: DiffFixture = await openAt(await settledDiff(BEFORE, AFTER), DiffLayout.SideBySide, place);
    await WrappedSides.settledAsync(view);

    expect(WrappedSides.scrollers(view).map(t => Math.round(t.scrollLeft))).toEqual([120, 120]);
  });

  it("opens the next diff in the same view at its own place", async () => {
    whole();
    const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(BEFORE, AFTER, DiffLayout.SideBySide), 90);
    const view: DiffFixture = await DiffFixture.renderAsync(LINES.join("\n"), EDITED, DiffLayout.SideBySide);
    await WrappedSides.scrollToRowAsync(view, 20);
    view.fixture.componentRef.setInput("startPlace", place);
    view.fixture.componentRef.setInput("diff", await settledDiff(BEFORE, AFTER));
    await WrappedSides.settledAsync(view);

    expect(tops(view)).toEqual(["line 60", "line 60"]);
  });
});
