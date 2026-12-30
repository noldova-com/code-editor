/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextDocument, TextEdit, TextRange } from "@noldova/code.editor";
import type { CodeBarAction } from "@noldova/code.editor.angular";
import { DiffSide, DocumentDiff } from "@noldova/code.editor.diff";
import { List } from "@noldova/context.collections";
import { describe, expect, it, onTestFinished } from "vitest";

import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffBar } from "../../../../src/app/models/diff-bar.ts";
import type { DiffPlace } from "../../../../src/app/models/diff-place.ts";
import { DiffEditorSettings } from "../../../../src/app/services/diff-editor-settings.ts";
import { ChangeBars } from "../../../fixtures/change-bars.fixture.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { DiffInputs } from "../../../fixtures/diff-inputs.fixture.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { HeldRunner } from "../../../fixtures/held-runner.fixture.ts";
import { LeftPlace } from "../../../fixtures/left-place.fixture.ts";
import { OtherLook } from "../../../fixtures/other-look.fixture.ts";
import { RowKind } from "../../../fixtures/row-kind.fixture.ts";
import { ScrollKeys } from "../../../fixtures/scroll-keys.fixture.ts";
import { SeenFrames } from "../../../fixtures/seen-frames.fixture.ts";
import { WrappedSides } from "../../../fixtures/wrapped-sides.fixture.ts";

const LONG: string = WrappedSides.words;
const LINES: readonly string[] = Array.from({ length: 160 }, (_, i) => `line ${i} ${LONG}`);
const GONE: readonly string[] = Array.from({ length: 30 }, (_, i) => `gone ${i} ${LONG}`);
const BEFORE: string = [...LINES.slice(0, 40), ...GONE, ...LINES.slice(40)].join("\n");
const AFTER: string = LINES.map((t, i) => i === 100 ? `new ${LONG}\n${t}` : t).join("\n");
const EDITED: string = LINES.map((t, i) => i === 60 ? `${t} edited` : t).join("\n");
const AFTER_GONE: string = LINES.join("\n");
const TAIL: string = LINES.slice(0, 40).join("\n");
const GONE_TAIL: string = [...LINES.slice(0, 40), ...GONE].join("\n");
const LEFT: readonly LeftPlace[] = [
  new LeftPlace("a line of both sides, side by side", BEFORE, AFTER, 90, DiffLayout.SideBySide, DiffLayout.SideBySide, "line 60 | line 60"),
  new LeftPlace("a line of both sides, left inline and opened side by side", BEFORE, AFTER, 90, DiffLayout.Inline, DiffLayout.SideBySide, "line 60 | line 60"),
  new LeftPlace("a line of both sides, left side by side and opened inline", BEFORE, AFTER, 90, DiffLayout.SideBySide, DiffLayout.Inline, "line 60"),
  new LeftPlace("a removed line, side by side", BEFORE, AFTER, 50, DiffLayout.SideBySide, DiffLayout.SideBySide, "gone 10 | "),
  new LeftPlace("a removed line, left inline and opened side by side", BEFORE, AFTER, 50, DiffLayout.Inline, DiffLayout.SideBySide, "gone 10 | "),
  new LeftPlace("a removed line, left side by side and opened inline", BEFORE, AFTER, 50, DiffLayout.SideBySide, DiffLayout.Inline, "gone 10"),
  new LeftPlace("a removed line, inline", BEFORE, AFTER, 50, DiffLayout.Inline, DiffLayout.Inline, "gone 10"),
  new LeftPlace("an added line, side by side", AFTER_GONE, BEFORE, 50, DiffLayout.SideBySide, DiffLayout.SideBySide, " | gone 10"),
  new LeftPlace("an added line, left inline and opened side by side", AFTER_GONE, BEFORE, 50, DiffLayout.Inline, DiffLayout.SideBySide, " | gone 10"),
  new LeftPlace("an added line, left side by side and opened inline", AFTER_GONE, BEFORE, 50, DiffLayout.SideBySide, DiffLayout.Inline, "gone 10"),
  new LeftPlace("a removed last line, side by side", GONE_TAIL, TAIL, 45, DiffLayout.SideBySide, DiffLayout.SideBySide, "gone 5 | "),
  new LeftPlace("a removed last line, left inline and opened side by side", GONE_TAIL, TAIL, 45, DiffLayout.Inline, DiffLayout.SideBySide, "gone 5 | "),
  new LeftPlace("a removed last line, left side by side and opened inline", GONE_TAIL, TAIL, 45, DiffLayout.SideBySide, DiffLayout.Inline, "gone 5"),
  new LeftPlace("a removed last line, inline", GONE_TAIL, TAIL, 45, DiffLayout.Inline, DiffLayout.Inline, "gone 5")
];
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
  const linesOf = (view: DiffFixture): readonly unknown[] => {
    const place: DiffPlace | null = view.fixture.componentInstance.place();

    return [place?.original?.line, place?.modified?.line, place?.modified?.embeddedLine];
  };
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
    onTestFinished(() => {
      document.documentElement.style.removeProperty("--nol-code-editor-font-size");
    });
    const frames: SeenFrames = new SeenFrames();
    const view: DiffFixture = await openAt(diff, DiffLayout.SideBySide, place, { wrap });
    view.host.style.width = width;
    await WrappedSides.settledAsync(view);
    const shown: readonly string[] = tops(view);
    const seen: readonly string[] = await frames.endAsync();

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

  it.each(LEFT)("shows $name at once while the texts are still compared, and doesn't move when they are, wrapped or not", async left => {
    whole();
    const shown: (readonly unknown[])[] = [];
    for (const wrap of [false, true]) {
      const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(left.before, left.after, left.from), left.row);
      const runner: HeldRunner = new HeldRunner();
      const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText(left.before), TextDocument.fromText(left.after), undefined, runner);
      const frames: SeenFrames = new SeenFrames();
      const view: DiffFixture = await openAt(diff, left.to, place, { wrap });
      await WrappedSides.settledAsync(view);
      const pending: readonly unknown[] = [diff.pending, tops(view).join(SeenFrames.SEPARATOR), linesOf(view)];
      runner.release();
      await diff.settledAsync();
      await WrappedSides.settledAsync(view);
      shown.push([...pending, tops(view).join(SeenFrames.SEPARATOR), await frames.endAsync()]);
      expect(linesOf(view)).toEqual(pending[2]);
      view.fixture.destroy();
    }

    const expected: readonly unknown[] = [true, left.shown, expect.anything(), left.shown, [left.shown]];
    expect(shown).toEqual([expected, expected]);
  });

  it("opens inline at the change whose bar row was at the top side by side", async () => {
    whole();
    const bars: ChangeBars = new ChangeBars([new DiffBar(DiffSide.Original, "Was", null, new List<CodeBarAction>())]);
    const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(AFTER_GONE, BEFORE, DiffLayout.SideBySide, null, undefined,
      { [DiffInputs.bars]: bars }), 40);
    const view: DiffFixture = await openAt(await settledDiff(AFTER_GONE, BEFORE), DiffLayout.Inline, place);
    await WrappedSides.settledAsync(view);

    expect(tops(view)).toEqual(["gone 0"]);
  });

  it("keeps the opened parts when a person scrolls and leaves before the texts are compared", async () => {
    const texts: readonly string[] = [LINES.join("\n"), EDITED];
    const heldDiff = (runner: HeldRunner): DocumentDiff =>
      new DocumentDiff(TextDocument.fromText(texts[0] ?? ""), TextDocument.fromText(texts[1] ?? ""), undefined, runner);
    const first: DiffFixture = await DiffFixture.renderAsync(texts[0] ?? "", texts[1] ?? "", DiffLayout.SideBySide);
    first.click(0, 0);
    await WrappedSides.settledAsync(first);
    const place: DiffPlace | null = first.fixture.componentInstance.place();
    first.fixture.componentRef.setInput(DiffInputs.diff, heldDiff(new HeldRunner()));
    const unknown: DiffPlace | null = await leftAt(first, 30);
    const known: DiffPlace | null = await leftAt(await openAt(heldDiff(new HeldRunner()), DiffLayout.SideBySide, place), 30);
    const shown: (readonly string[])[] = [];
    for (const left of [unknown, known]) {
      const runner: HeldRunner = new HeldRunner();
      const diff: DocumentDiff = heldDiff(runner);
      const view: DiffFixture = await openAt(diff, DiffLayout.SideBySide, left);
      await WrappedSides.settledAsync(view);
      const pending: readonly string[] = tops(view);
      runner.release();
      await diff.settledAsync();
      await WrappedSides.settledAsync(view);
      shown.push([...pending, ...tops(view)]);
      view.fixture.destroy();
    }

    expect([unknown?.changes, known?.changes?.count()]).toEqual([null, 1]);
    expect([unknown, known].map(t => t?.opened.toArray())).toEqual([[0], [0]]);
    expect(shown).toEqual([["line 30", "line 30", "line 30", "line 30"], ["line 30", "line 30", "line 30", "line 30"]]);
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

  it.each([["ltr", 120], ["rtl", -120]])("opens as far sideways as it was left, on both sides (%s)", async (direction, sideways) => {
    whole();
    document.documentElement.dir = direction;
    onTestFinished(() => document.documentElement.removeAttribute("dir"));
    const first: DiffFixture = await DiffFixture.renderAsync(BEFORE, AFTER, DiffLayout.SideBySide);
    WrappedSides.scrollers(first).forEach(t => {
      t.scrollLeft = sideways;
    });
    const place: DiffPlace | null = await leftAt(first, 90);
    const view: DiffFixture = await openAt(await settledDiff(BEFORE, AFTER), DiffLayout.SideBySide, place);
    await WrappedSides.settledAsync(view);

    expect(WrappedSides.scrollers(view).map(t => Math.round(t.scrollLeft))).toEqual([sideways, sideways]);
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

  it.each([[0, 1, "scroll key", "line 20"], [1, 0, "scroll key", "line 20"], [0, 1, "arrow key", "line 1"], [1, 0, "arrow key", "line 1"]] as const)("lets side %i's first step lead side %i in the next diff, at the row it followed to in the last one, by a %s to %s", async (stepped, led, way, shown) => {
    whole();
    const same: string = LINES.join("\n");
    const place: DiffPlace | null = await leftAt(await DiffFixture.renderAsync(same, EDITED, DiffLayout.SideBySide), 19);
    const view: DiffFixture = await DiffFixture.renderAsync(same, EDITED, DiffLayout.SideBySide);
    await WrappedSides.settledAsync(view);
    const height: number = view.box(0, DiffSelectors.line, 0).height;
    WrappedSides.scrollInSteps(view, led, 20, 20 * height);
    await WrappedSides.settledAsync(view);
    const followed: readonly string[] = tops(view);
    view.fixture.componentRef.setInput("startPlace", place);
    view.fixture.componentRef.setInput("diff", await settledDiff(same, EDITED));
    await WrappedSides.settledAsync(view);
    const opened: readonly string[] = tops(view);
    const input: HTMLElement = view.one(view.pane(stepped), DiffSelectors.input);
    if (way === "scroll key")
      ScrollKeys.hold(input);
    else
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", code: "ArrowDown", bubbles: true, cancelable: true }));
    await WrappedSides.settledAsync(view);

    expect([followed, opened, tops(view), positions(view)]).toEqual([["line 20", "line 20"], ["line 19", "line 19"], [shown, shown], 1]);
  });

  it("keeps a part after a change of whitespace alone when the texts were compared without such changes before", async () => {
    DiffFixture.useSettings({ [DiffEditorSettings.showWhitespaceChanges.id]: true });
    const spaced: string = LINES.map((t, i) => i === 20 ? `  ${t}` : i === 60 ? `${t} edited` : t).join("\n");
    const first: DiffFixture = await DiffFixture.renderAsync(LINES.join("\n"), spaced, DiffLayout.SideBySide);
    await first.diff.settledAsync();
    await WrappedSides.settledAsync(first);
    first.click(0, first.kinds(0).indexOf(RowKind.Fold, 1));
    await WrappedSides.settledAsync(first);
    await WrappedSides.scrollToRowAsync(first, 20);
    const left: readonly string[] = tops(first);
    const place: DiffPlace | null = await leftAt(first, 20);
    const runner: HeldRunner = new HeldRunner();
    runner.release();
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText(LINES.join("\n")), TextDocument.fromText(spaced), undefined, runner);
    await diff.settledAsync();
    runner.hold();
    const view: DiffFixture = await openAt(diff, DiffLayout.SideBySide, place);
    await WrappedSides.settledAsync(view);
    const pending: readonly unknown[] = [diff.pending, view.fixture.componentInstance.place()?.opened.toArray()];
    runner.release();
    await diff.settledAsync();
    await WrappedSides.settledAsync(view);

    expect(place?.opened.count()).toBe(1);
    expect(pending).toEqual([true, place?.opened.toArray()]);
    expect([tops(view), view.fixture.componentInstance.place()?.opened.toArray()]).toEqual([left, place?.opened.toArray()]);
    expect(left[0]?.startsWith("line ")).toBe(true);
  });

  it("goes to the start with no part open when the next diff in the same view has fewer lines than its place", async () => {
    const first: DiffFixture = await DiffFixture.renderAsync(LINES.join("\n"), EDITED, DiffLayout.SideBySide);
    first.click(0, 0);
    await WrappedSides.settledAsync(first);
    await WrappedSides.scrollToRowAsync(first, 46);
    const place: DiffPlace | null = first.fixture.componentInstance.place();
    const short: readonly string[] = LINES.slice(0, 43);
    first.fixture.componentRef.setInput("startPlace", place);
    first.fixture.componentRef.setInput(DiffInputs.diff, await settledDiff(short.join("\n"), short.map((t, i) => i === 40 ? `${t} edited` : t).join("\n")));
    await WrappedSides.settledAsync(first);

    expect(place?.modified?.line).toBe(46);
    expect(tops(first).map(t => t.startsWith("Show"))).toEqual([true, true]);
    expect([WrappedSides.scrollers(first).map(t => t.scrollTop), first.fixture.componentInstance.place()]).toEqual([[0, 0], null]);
  });

  it.each([DiffLayout.SideBySide, DiffLayout.Inline])("has no place at its start in layout %s", async layout => {
    whole();
    const view: DiffFixture = await DiffFixture.renderAsync(BEFORE, AFTER, layout);

    expect(view.fixture.componentInstance.place()).toBeNull();
  });

  it("tells none of the last diff's opened parts for the next one in the same view, compared already and without a place", async () => {
    const first: DiffFixture = await DiffFixture.renderAsync(LINES.join("\n"), EDITED, DiffLayout.SideBySide);
    first.click(0, 0);
    await WrappedSides.settledAsync(first);
    const view: DiffFixture = await openAt(await settledDiff(LINES.join("\n"), EDITED), DiffLayout.SideBySide, await leftAt(first, 20));
    await WrappedSides.settledAsync(view);
    await WrappedSides.scrollToRowAsync(view, 5);
    const opened: readonly number[] | undefined = view.fixture.componentInstance.place()?.opened.toArray();
    view.fixture.componentRef.setInput("startPlace", null);
    view.fixture.componentRef.setInput(DiffInputs.diff, await settledDiff(LINES.join("\n"), LINES.map((t, i) => i === 3 ? `${t} edited` : t).join("\n")));
    await WrappedSides.settledAsync(view);

    expect([opened, view.fixture.componentInstance.place()?.opened.toArray() ?? []]).toEqual([[0], []]);
  });

  it("stays where it is when the next diff in the same view comes without a place", async () => {
    whole();
    const view: DiffFixture = await DiffFixture.renderAsync(LINES.join("\n"), EDITED, DiffLayout.SideBySide);
    await WrappedSides.scrollToRowAsync(view, 20);
    view.fixture.componentRef.setInput(DiffInputs.diff, await settledDiff(LINES.join("\n"), LINES.map((t, i) => i === 80 ? `${t} edited` : t).join("\n")));
    await WrappedSides.settledAsync(view);

    expect(tops(view)).toEqual(["line 20", "line 20"]);
  });
});
