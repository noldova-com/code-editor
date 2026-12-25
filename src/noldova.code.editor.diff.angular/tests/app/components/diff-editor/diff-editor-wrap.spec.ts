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
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffEditorSettings } from "../../../../src/app/services/diff-editor-settings.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { DiffValues } from "../../../fixtures/diff-values.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { EarlyScrollCase } from "../../../fixtures/early-scroll-case.fixture.ts";
import { FirstRowCase } from "../../../fixtures/first-row-case.fixture.ts";
import { HeldChannel } from "../../../fixtures/held-channel.fixture.ts";
import { HeldRunner } from "../../../fixtures/held-runner.fixture.ts";
import { KeptRowCase } from "../../../fixtures/kept-row-case.fixture.ts";
import { LateScrollCase } from "../../../fixtures/late-scroll-case.fixture.ts";
import { RowKind } from "../../../fixtures/row-kind.fixture.ts";
import { ThemeMode } from "../../../fixtures/theme-mode.fixture.ts";
import { WrappedSides } from "../../../fixtures/wrapped-sides.fixture.ts";

const LONG: string = WrappedSides.words;
const BEFORE: string = ["a", LONG, `old ${LONG} ${LONG} ${LONG}`, "same", `gone ${LONG}`, "tail", LONG].join("\n");
const AFTER: string = ["a", LONG, "new", `added ${LONG}`, "same", "tail", LONG].join("\n");
const FIRST_ROWS: readonly FirstRowCase[] = [
  new FirstRowCase("lines are added there", DiffLayout.SideBySide, "", `one ${LONG}\ntwo ${LONG}\n`, 1, "one "),
  new FirstRowCase("lines are removed there", DiffLayout.SideBySide, `gone ${LONG}\n`, "", 0, "gone "),
  new FirstRowCase("a line is replaced there, in one column", DiffLayout.Inline, `gone ${LONG}\n`, `one ${LONG}\n`, 0, "gone ")
];
const KEPT_ROWS: readonly KeptRowCase[] = [
  new KeptRowCase("removed lines", DiffLayout.SideBySide, true, 0),
  new KeptRowCase("added lines beside a blank", DiffLayout.SideBySide, false, 1),
  new KeptRowCase("removed lines in one column", DiffLayout.Inline, true, 0)
];
const LATE_SCROLLS: readonly LateScrollCase[] = [
  new LateScrollCase("the original side is broken and the browser tells late of an earlier scroll of the modified side", 0, 1, 0),
  new LateScrollCase("the original side is broken and a person scrolls the modified side", 0, 1, 1),
  new LateScrollCase("the modified side is broken and the browser tells late of an earlier scroll of the original side", 1, 0, 0),
  new LateScrollCase("the modified side is broken and a person scrolls the original side", 1, 0, 1),
  new LateScrollCase("the modified side is broken and the browser tells late of its own earlier scroll", 1, 1, 0),
  new LateScrollCase("the modified side is broken and a person scrolls it", 1, 1, 1)
];
const EARLY_SCROLLS: readonly EarlyScrollCase[] = [
  new EarlyScrollCase("a blank is at the top of the original side, which is broken first", 0, true),
  new EarlyScrollCase("a blank is at the top of the original side and the modified side is broken first", 1, true),
  new EarlyScrollCase("text is at the top of both and the original side is broken first", 0, false),
  new EarlyScrollCase("text is at the top of both and the modified side is broken first", 1, false)
];

describe("DiffEditorComponent with wrapped lines", () => {
  it("keeps the two sides level row by row, in Light and Dark, where a change's sides wrap to different heights and where lines stand beside a blank", async () => {
    const root: HTMLElement = document.documentElement;
    onTestFinished(() => root.removeAttribute(ThemeMode.attribute));
    const view: DiffFixture = await DiffFixture.renderAsync(BEFORE, AFTER, DiffLayout.SideBySide);
    view.host.style.height = "60rem";
    await WrappedSides.settledAsync(view);
    const plain: readonly (readonly string[])[] = [view.texts(0, DiffSelectors.line), view.texts(1, DiffSelectors.line)];
    for (const mode of [ThemeMode.light, ThemeMode.dark]) {
      root.setAttribute(ThemeMode.attribute, mode);
      await WrappedSides.wrapAsync(view);
      const left: ReadonlyMap<string, number> = WrappedSides.startRows(view, 0);
      const right: ReadonlyMap<string, number> = WrappedSides.startRows(view, 1);

      expect(WrappedSides.uneven(view)).toEqual([]);
      expect([1, 2, 3, 4, 6, 7].map(t => left.get(String(t)))).toEqual([1, 2, 3, 5, 6, 7].map(t => right.get(String(t))));
      expect(left.get("2")).toBe(1);
      expect((left.get("3") ?? 0) - 1).toBeGreaterThan(1);
      expect(BEFORE.split("\n").map((_, i) => WrappedSides.textOf(view, 0, i))).toEqual(BEFORE.split("\n"));
      expect(AFTER.split("\n").map((_, i) => WrappedSides.textOf(view, 1, i))).toEqual(AFTER.split("\n"));
      const changed: number = right.get("3") ?? 0;
      const height: number = (right.get("4") ?? 0) - changed;
      expect(height).toBeGreaterThan(3);
      expect(view.kinds(0).slice(changed, changed + height)).toEqual(Array.from({ length: height }, () => RowKind.Removed));
      expect(view.kinds(1).slice(changed, changed + height)).toEqual(Array.from({ length: height }, () => RowKind.Added));
      const added: number = right.get("4") ?? 0;
      const addedRows: number = (right.get("5") ?? 0) - added;
      expect(addedRows).toBeGreaterThan(1);
      expect(view.kinds(0).slice(added, added + addedRows)).toEqual(Array.from({ length: addedRows }, () => RowKind.Spacer));
      expect(view.texts(1, DiffSelectors.sign).slice(changed, changed + 2)).toEqual(["+", ""]);
    }
    await WrappedSides.wrapAsync(view, false);
    expect([view.texts(0, DiffSelectors.line), view.texts(1, DiffSelectors.line)]).toEqual(plain);
  });

  it("stays level in a long document, before all of its lines are broken and after", async () => {
    const lines: readonly string[] = Array.from({ length: 11_000 }, (_, i) => `${i} ${LONG}`);
    const view: DiffFixture = await DiffFixture.renderAsync(lines.join("\n"), lines.map((t, i) => i % 6 === 3 ? `${t} ${LONG}` : t).join("\n"), DiffLayout.SideBySide);
    view.host.style.width = "50rem";
    await WrappedSides.scrollToRowAsync(view, 10_000);
    const uneven: (readonly string[])[] = [];
    const tops: string[] = [];
    view.fixture.componentRef.setInput("wrap", true);
    view.fixture.detectChanges();
    for (let round: number = 0; round < 2; round++) {
      uneven.push(WrappedSides.uneven(view));
      tops.push(...WrappedSides.topTexts(view).map(t => t.split(" ")[0] ?? ""));
      await DomWait.untilAsync("every line is broken", () => WrappedSides.scrollers(view).every(t => t.scrollHeight > 1.5 * lines.length * view.box(0, DiffSelectors.line, 0).height));
      await WrappedSides.settledAsync(view);
    }

    expect(uneven).toEqual([[], []]);
    expect(tops).toEqual(["10000", "10000", "10000", "10000"]);
  });

  it.each(LATE_SCROLLS)("shows the same lines on both sides when $name before the sides are drawn level again", async ({ broken, pane, scrolled }) => {
    const lines: readonly string[] = Array.from({ length: 11_000 }, (_, i) => `${i} ${LONG}`);
    const view: DiffFixture = await DiffFixture.renderAsync(lines.join("\n"), lines.map((t, i) => i % 6 === 3 ? `${t} ${LONG}` : t).join("\n"), DiffLayout.SideBySide);
    view.host.style.width = "50rem";
    await WrappedSides.scrollToRowAsync(view, 10_000);
    vi.stubGlobal("MessageChannel", HeldChannel);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    view.fixture.componentRef.setInput("wrap", true);
    view.fixture.detectChanges();
    vi.unstubAllGlobals();
    const sides: readonly HeldChannel[] = HeldChannel.takeOpen();
    const starts: ReadonlyMap<string, number> = WrappedSides.startRows(view, 0);
    const lineRows: number = (starts.get("10002") ?? 0) - (starts.get("10001") ?? 0);
    // Nothing is awaited in between, so nothing is drawn between the last broken line and the scroll.
    sides[broken]?.runToEnd();
    const counts: readonly number[] = [broken, 1 - broken].map(t => view.view(t).wrappedLines().size);
    const scroller: HTMLElement = view.one(view.pane(pane), DiffSelectors.scroller);
    scroller.scrollTop += scrolled * lineRows * view.box(0, DiffSelectors.line, 0).height;
    scroller.dispatchEvent(new Event(DiffValues.scroll));
    await WrappedSides.settledAsync(view);
    const tops: string[] = [...WrappedSides.topTexts(view)];
    sides[1 - broken]?.runToEnd();
    await WrappedSides.settledAsync(view);
    tops.push(...WrappedSides.topTexts(view));

    expect(sides.length).toBe(2);
    expect(counts[0]).toBe(lines.length);
    expect(counts[1]).toBeLessThan(lines.length);
    expect(lineRows).toBeGreaterThan(1);
    expect(tops.map(t => t.split(" ")[0])).toEqual(Array.from({ length: 4 }, () => String(10_000 + scrolled)));
    expect(WrappedSides.uneven(view)).toEqual([]);
  });

  it.each(EARLY_SCROLLS)("stays where a person scrolled within the lines already broken while the rest is broken when $name", async ({ broken, isBlank }) => {
    const lines: readonly string[] = Array.from({ length: 11_000 }, (_, i) => `${i} ${LONG}`);
    const view: DiffFixture = await DiffFixture.renderAsync(lines.join("\n"), lines.map((t, i) => i % 6 === 3 ? `${t} ${LONG}` : t).join("\n"), DiffLayout.SideBySide);
    view.host.style.width = "50rem";
    view.host.style.height = "40rem";
    await WrappedSides.scrollToRowAsync(view, 10_000);
    vi.stubGlobal("MessageChannel", HeldChannel);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    view.fixture.componentRef.setInput("wrap", true);
    view.fixture.detectChanges();
    vi.unstubAllGlobals();
    const sides: readonly HeldChannel[] = HeldChannel.takeOpen();
    await WrappedSides.settledAsync(view);
    const [first = 0] = WrappedSides.rowsAbove(view, "10006");
    const [next = 0] = WrappedSides.rowsAbove(view, "10007");
    WrappedSides.scrollInSteps(view, 0, isBlank ? next - 1 : first, view.box(0, DiffSelectors.line, 0).height);
    await WrappedSides.settledAsync(view);
    const above: (readonly number[])[] = [WrappedSides.rowsAbove(view, "10007")];
    const tops: readonly string[] = WrappedSides.topTexts(view);
    for (const side of [broken, 1 - broken]) {
      sides[side]?.runToEnd();
      await WrappedSides.settledAsync(view);
      above.push(WrappedSides.rowsAbove(view, "10007"));
    }

    expect(sides.length).toBe(2);
    expect(next - first).toBeGreaterThan(2);
    expect(tops.map(t => t === "")).toEqual([isBlank, false]);
    const rows: number = isBlank ? 1 : next - first;
    expect(above).toEqual([[rows, rows], [rows, rows], [rows, rows]]);
    expect(WrappedSides.uneven(view)).toEqual([]);
  });

  it("stays level when the sides have unequal widths, when the view gets narrower, after an edit, and while one side scrolls the other", async () => {
    const many: readonly string[] = Array.from({ length: 60 }, (_, i) => i % 3 === 0 ? `${i} ${LONG}` : `line ${i}`);
    const view: DiffFixture = await DiffFixture.renderAsync(many.join("\n"), many.map((t, i) => i % 7 === 3 ? `${t} ${LONG}` : t).join("\n"), DiffLayout.SideBySide);
    await WrappedSides.wrapAsync(view);
    const uneven: string[] = [...WrappedSides.uneven(view)];
    view.pane(0).style.flex = "0 0 14rem";
    await WrappedSides.settledAsync(view);
    const widths: readonly number[] = [view.pane(0).clientWidth, view.pane(1).clientWidth];
    uneven.push(...WrappedSides.uneven(view));
    await WrappedSides.resizeAsync(view, "34rem");
    uneven.push(...WrappedSides.uneven(view));
    view.diff.modified.apply(new List<TextEdit>([new TextEdit(TextRange.of(1, 0, 1, 0), `typed ${LONG} ${LONG} `)]));
    await view.diff.settledAsync();
    await WrappedSides.settledAsync(view);
    uneven.push(...WrappedSides.uneven(view));
    const scrollers: readonly HTMLElement[] = [0, 1].map(t => view.one(view.pane(t), DiffSelectors.scroller));
    const [left, right] = scrollers;
    if (!Object.isUndefined(left) && !Object.isUndefined(right)) {
      right.scrollTop = 600;
      right.dispatchEvent(new Event(DiffValues.scroll));
      await DomWait.untilEventAsync("the left side follows", left, DiffValues.scroll, () => left.scrollTop === right.scrollTop);
    }
    await WrappedSides.settledAsync(view);

    expect(widths[0]).not.toBe(widths[1]);
    expect(scrollers.map(t => t.scrollTop)).toEqual([600, 600]);
    expect(scrollers[0]?.scrollHeight).toBe(scrollers[1]?.scrollHeight);
    expect([...uneven, ...WrappedSides.uneven(view)]).toEqual([]);
  });

  it("wraps the one-column view's lines, the removed ones too, each numbered and signed on its first row, and goes back to level sides after it", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync(BEFORE, AFTER, DiffLayout.Inline);
    view.host.style.height = "60rem";
    view.host.style.width = "24rem";
    await WrappedSides.wrapAsync(view);
    const kinds: readonly string[] = view.kinds(0);
    const removed: number = kinds.indexOf(RowKind.Removed);
    const signs: readonly string[] = view.texts(0, DiffSelectors.sign);
    const scroller: HTMLElement = view.one(view.pane(0), DiffSelectors.scroller);

    expect(kinds.filter(t => t === RowKind.Removed).length).toBeGreaterThan(4);
    expect(signs.filter(t => t !== "").length).toBe(4);
    expect(signs[removed]).not.toBe("");
    expect(signs[removed + 1]).toBe("");
    expect(view.texts(0, DiffSelectors.line).join("")).toContain(`old ${LONG} ${LONG} ${LONG}`);
    expect(scroller.scrollWidth).toBe(scroller.clientWidth);

    view.fixture.componentRef.setInput("layout", DiffLayout.SideBySide);
    await WrappedSides.settledAsync(view);
    expect(WrappedSides.uneven(view)).toEqual([]);
  });

  it("keeps the sides level around folded unchanged lines and while one is opened", async () => {
    const many: readonly string[] = Array.from({ length: 40 }, (_, i) => `${i} ${LONG}`);
    const view: DiffFixture = await DiffFixture.renderAsync(many.join("\n"), many.map((t, i) => i === 20 ? `${t} ${LONG} ${LONG}` : t).join("\n"), DiffLayout.SideBySide);
    await WrappedSides.wrapAsync(view);
    const fold: number = view.kinds(0).indexOf(RowKind.Fold);
    const uneven: string[] = [...WrappedSides.uneven(view)];
    view.click(0, fold);
    await WrappedSides.settledAsync(view);

    expect(fold).toBe(0);
    expect(view.kinds(0)[0]).not.toBe(RowKind.Fold);
    expect([...uneven, ...WrappedSides.uneven(view)]).toEqual([]);
  });

  it.each(FIRST_ROWS)("opens at the document's first row with wrapping on when the diff lands after the view got its width and $name", async ({ layout, original, modified, pane, first }) => {
    DiffFixture.useSettings({ [DiffEditorSettings.minimumHiddenLines.id]: 100_000 });
    const rest: string = [LONG, ...DiffFixture.lines(80)].join("\n");
    const runner: HeldRunner = new HeldRunner();
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText(`${original}${rest}`), TextDocument.fromText(`${modified}${rest}`), undefined, runner);
    const view: DiffFixture = await DiffFixture.openAsync(diff, layout, null, { wrap: true });
    await WrappedSides.settledAsync(view);
    await WrappedSides.resizeAsync(view, "24rem");
    const before: number = view.fixture.componentInstance.changeCount();
    runner.release();
    await diff.settledAsync();
    await WrappedSides.settledAsync(view);

    expect([before, view.fixture.componentInstance.changeCount()]).toEqual([0, 1]);
    expect(WrappedSides.scrollers(view).map(t => t.scrollTop)).toEqual(WrappedSides.scrollers(view).map(() => 0));
    expect((WrappedSides.topTexts(view)[pane] ?? "").startsWith(first)).toBe(true);
  });

  it.each(KEPT_ROWS)("keeps the row at the top there when wrapping goes on and off among $name", async ({ layout, isRemoved, pane }) => {
    DiffFixture.useSettings({ [DiffEditorSettings.minimumHiddenLines.id]: 100_000 });
    const start: readonly string[] = DiffFixture.lines(5).map(t => `${t} ${LONG}`);
    const changed: readonly string[] = Array.from({ length: 10 }, (_, i) => `only${i} ${LONG}`);
    const rest: readonly string[] = DiffFixture.lines(80);
    const longer: string = [...start, ...changed, ...rest].join("\n");
    const shorter: string = [...start, ...rest].join("\n");
    const view: DiffFixture = await DiffFixture.renderAsync(isRemoved ? longer : shorter, isRemoved ? shorter : longer, layout);
    view.host.style.width = "24rem";
    await WrappedSides.settledAsync(view);
    await WrappedSides.scrollToRowAsync(view, 9);
    const tops: string[] = [WrappedSides.topTexts(view)[pane] ?? ""];
    for (const wrap of [true, false]) {
      await WrappedSides.wrapAsync(view, wrap);
      tops.push(WrappedSides.topTexts(view)[pane] ?? "");

      expect(new Set(WrappedSides.scrollers(view).map(t => t.scrollTop)).size).toBe(1);
    }

    expect(tops.map(t => t.split(" ")[0])).toEqual(["only4", "only4", "only4"]);
  });

  it("keeps the words at the top of the original side through several widths while the top is inside one line of many rows, with the other side at the same row", async () => {
    const words: string = Array.from({ length: 3000 }, (_, i) => `w${i}.`).join(" ");
    const view: DiffFixture = await DiffFixture.renderAsync(`${words} old`, `${words} new`, DiffLayout.SideBySide);
    view.host.style.width = "50rem";
    await WrappedSides.wrapAsync(view);
    await WrappedSides.scrollToRowAsync(view, 80);
    const first: string = WrappedSides.topTexts(view)[0]?.split(" ")[0] ?? "";
    const held: boolean[] = [];
    for (const width of ["31rem", "47rem", "29rem", "43rem", "27rem", "39rem"]) {
      await WrappedSides.resizeAsync(view, width);
      held.push((WrappedSides.topTexts(view)[0] ?? "").split(" ").includes(first));

      expect(new Set(WrappedSides.scrollers(view).map(t => t.scrollTop)).size).toBe(1);
    }

    expect(first).toMatch(/^w\d{3,}\.$/u);
    expect(held).toEqual([true, true, true, true, true, true]);
    expect(WrappedSides.uneven(view)).toEqual([]);
  });

  it.each([DiffSide.Original, DiffSide.Modified])("stays at the text scrolled to in small steps on side %s when the width changes again", async side => {
    const words: string = Array.from({ length: 3000 }, (_, i) => `w${i}.`).join(" ");
    const view: DiffFixture = await DiffFixture.renderAsync(`${words} old`, `${words} new`, DiffLayout.SideBySide);
    view.host.style.width = "50rem";
    await WrappedSides.wrapAsync(view);
    await WrappedSides.scrollToRowAsync(view, 80);
    await WrappedSides.resizeAsync(view, "47rem");
    const kept: string = WrappedSides.topTexts(view)[0] ?? "";
    WrappedSides.scrollInSteps(view, side === DiffSide.Original ? 0 : 1, 30, 2);
    await WrappedSides.settledAsync(view);
    const shown: string = WrappedSides.topTexts(view)[0]?.split(" ")[0] ?? "";
    await WrappedSides.resizeAsync(view, "31rem");

    expect(shown).toMatch(/^w\d{3,}\.$/u);
    expect(kept.split(" ")).not.toContain(shown);
    expect((WrappedSides.topTexts(view)[0] ?? "").split(" ")).toContain(shown);
    expect(new Set(WrappedSides.scrollers(view).map(t => t.scrollTop)).size).toBe(1);
  });

  it("stays where it is when lines are typed at the top of the view, though the other side gets a blank there", async () => {
    DiffFixture.useSettings({ [DiffEditorSettings.minimumHiddenLines.id]: 100_000 });
    const text: string = [...DiffFixture.lines(60), ...DiffFixture.lines(20).map(t => `${t} ${LONG}`)].join("\n");
    const view: DiffFixture = await DiffFixture.renderAsync(text, text, DiffLayout.SideBySide);
    await WrappedSides.scrollToRowAsync(view, 30);
    await WrappedSides.wrapAsync(view);
    const tops: readonly string[] = WrappedSides.topTexts(view);
    const shown: readonly number[] = WrappedSides.scrollers(view).map(t => t.scrollTop);
    view.diff.modified.apply(new List<TextEdit>([new TextEdit(TextRange.of(30, 0, 30, 0), "typed 1\ntyped 2\n")]));
    await view.diff.settledAsync();
    await WrappedSides.settledAsync(view);

    expect(tops).toEqual(["line 30", "line 30"]);
    expect(shown[0]).toBeGreaterThan(0);
    expect(WrappedSides.scrollers(view).map(t => t.scrollTop)).toEqual(shown);
    expect(WrappedSides.topTexts(view)).toEqual(["", "typed 1"]);
    expect(WrappedSides.uneven(view)).toEqual([]);
  });

  it.each([DiffSide.Original, DiffSide.Modified])("stays where it is when a line above the view gets more rows by an edit on side %s", async side => {
    DiffFixture.useSettings({ [DiffEditorSettings.minimumHiddenLines.id]: 100_000 });
    const text: string = [...DiffFixture.lines(60), ...DiffFixture.lines(20).map(t => `${t} ${LONG}`)].join("\n");
    const view: DiffFixture = await DiffFixture.renderAsync(text, text, DiffLayout.SideBySide);
    await WrappedSides.scrollToRowAsync(view, 30);
    await WrappedSides.wrapAsync(view);
    const shown: readonly number[] = WrappedSides.scrollers(view).map(t => t.scrollTop);
    const edited: TextDocument = side === DiffSide.Original ? view.diff.original : view.diff.modified;
    edited.apply(new List<TextEdit>([new TextEdit(TextRange.of(10, 0, 10, 0), `${LONG} ${LONG} `)]));
    await view.diff.settledAsync();
    await WrappedSides.settledAsync(view);
    const tops: readonly string[] = WrappedSides.topTexts(view);

    expect(shown[0]).toBeGreaterThan(0);
    expect(WrappedSides.scrollers(view).map(t => t.scrollTop)).toEqual(shown);
    expect(tops[0]).toMatch(/^line 2\d$/u);
    expect(tops[1]).toBe(tops[0]);
    expect(WrappedSides.uneven(view)).toEqual([]);
  });
});
