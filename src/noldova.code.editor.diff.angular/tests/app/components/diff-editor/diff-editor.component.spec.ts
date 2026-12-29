/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TestBed } from "@angular/core/testing";
import { BuiltInTokenTypes, CommandContext, ConditionValues, CoreConditions, EditorFeatureSet, type IKeyBindingRule, KeyBindingRule, TextDocument, TextEdit, TextPosition, TextRange,
  TextSelection, UndoHistory } from "@noldova/code.editor";
import { CodeBar, CodeBarAction, CodeBarActionEvent, CodeEditorClasses, CodeEditorRegistries } from "@noldova/code.editor.angular";
import { DiffSide, DocumentDiff } from "@noldova/code.editor.diff";
import { type IReadOnlyList, List } from "@noldova/context.collections";
import { describe, expect, it, type MockInstance, onTestFinished, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { DiffEditorComponent } from "../../../../src/app/components/diff-editor/diff-editor.component.ts";
import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffBar } from "../../../../src/app/models/diff-bar.ts";
import type { DiffBarActionEvent } from "../../../../src/app/models/diff-bar-action-event.ts";
import { DiffEditorClasses } from "../../../../src/app/services/diff-editor-classes.ts";
import { DiffEditorCommands } from "../../../../src/app/services/diff-editor-commands.ts";
import { DiffEditorFeatures } from "../../../../src/app/services/diff-editor-features.ts";
import { DiffEditorRegistries } from "../../../../src/app/services/diff-editor-registries.ts";
import { DiffEditorSettings } from "../../../../src/app/services/diff-editor-settings.ts";
import { DiffWorker } from "../../../../src/app/services/diff-worker.ts";
import { Resources } from "../../../../src/resources.ts";
import { BandReach } from "../../../fixtures/band-reach.fixture.ts";
import { BarPlace } from "../../../fixtures/bar-place.fixture.ts";
import { ChangeBars } from "../../../fixtures/change-bars.fixture.ts";
import { CommentTokenizer } from "../../../fixtures/comment-tokenizer.fixture.ts";
import { DiffInputs } from "../../../fixtures/diff-inputs.fixture.ts";
import { DiffPresses } from "../../../fixtures/diff-presses.fixture.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { DiffValues } from "../../../fixtures/diff-values.fixture.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture.ts";
import { GutterEdge } from "../../../fixtures/gutter-edge.fixture.ts";
import { HeldRunner } from "../../../fixtures/held-runner.fixture.ts";
import { KeywordTokenizer } from "../../../fixtures/keyword-tokenizer.fixture.ts";
import { NextTask } from "../../../fixtures/next-task.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { RemovedChainTokenizer } from "../../../fixtures/removed-chain-tokenizer.fixture.ts";
import { ScrollKeys } from "../../../fixtures/scroll-keys.fixture.ts";
import { StyleColor } from "../../../fixtures/style-color.fixture.ts";
import { ThemeMode } from "../../../fixtures/theme-mode.fixture.ts";
import { RowKind } from "../../../fixtures/row-kind.fixture.ts";

describe(DiffEditorComponent.name, () => {
  it("shows the two texts side by side, row for row, with removed and added lines, their signs, their changed words and filler rows", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nkey b\nc\nd\ne", "a\nkey B\nB2\nc\ne", DiffLayout.SideBySide);

    expect(view.texts(0, DiffSelectors.line)).toEqual(["a", "key b", "", "c", "d", "e"]);
    expect(view.texts(1, DiffSelectors.line)).toEqual(["a", "key B", "B2", "c", "", "e"]);
    expect(view.texts(0, DiffSelectors.lineNumber)).toEqual(["1", "2-", "", "3", "4-", "5"]);
    expect(view.texts(1, DiffSelectors.lineNumber)).toEqual(["1", "2+", "3+", "4", "", "5"]);
    expect(view.kinds(0)).toEqual([RowKind.Plain, RowKind.Removed, RowKind.Spacer, RowKind.Plain, RowKind.Removed, RowKind.Plain]);
    expect(view.kinds(1)).toEqual([RowKind.Plain, RowKind.Added, RowKind.Added, RowKind.Plain, RowKind.Spacer, RowKind.Plain]);
    for (let row: number = 0; row < 6; row++) {
      const top: number = view.box(0, DiffSelectors.line, row).top;
      expect(PageStyle.rem(view.box(1, DiffSelectors.line, row).top - top)).toBe(0);
      expect(PageStyle.rem(view.box(0, DiffSelectors.row, row).top - top)).toBe(0);
      expect(PageStyle.rem(view.box(0, DiffSelectors.lineNumber, row).top - top)).toBe(0);
    }
    const left: HTMLElement = view.pane(0);
    const right: HTMLElement = view.pane(1);
    const removedRow: HTMLElement = view.all(left, DiffSelectors.row)[1] ?? left;
    const addedRow: HTMLElement = view.all(right, DiffSelectors.row)[1] ?? right;
    expect(getComputedStyle(view.one(removedRow, DiffSelectors.paint)).backgroundColor).toBe(PageStyle.paintOf(Resources.removedBackground, left));
    expect(getComputedStyle(view.one(addedRow, DiffSelectors.paint)).backgroundColor).toBe(PageStyle.paintOf(Resources.addedBackground, right));
    expect(PageStyle.rem(view.one(removedRow, DiffSelectors.paint).getBoundingClientRect().height - removedRow.getBoundingClientRect().height)).toBe(0);
    expect(PageStyle.rem(view.one(removedRow, DiffSelectors.paint).getBoundingClientRect().width - removedRow.getBoundingClientRect().width)).toBe(0);
    expect(getComputedStyle(view.all(left, DiffSelectors.row)[2] ?? left, DiffValues.before).backgroundImage).toContain(DiffValues.stripes);
    const removedGutter: HTMLElement = view.all(left, DiffSelectors.lineNumber)[1] ?? left;
    const addedGutter: HTMLElement = view.all(right, DiffSelectors.lineNumber)[1] ?? right;
    expect(getComputedStyle(view.one(removedGutter, DiffSelectors.sign)).color).toBe(PageStyle.colorOf(StyleColor.Text, Resources.removedColor, left));
    expect(getComputedStyle(view.one(addedGutter, DiffSelectors.sign)).color).toBe(PageStyle.colorOf(StyleColor.Text, Resources.addedNumber, right));
    expect(getComputedStyle(view.one(removedGutter, DiffSelectors.paint)).backgroundColor).toBe(PageStyle.paintOf(Resources.removedBackground, left));

    const removedChange: HTMLElement = view.one(left, DiffSelectors.change);
    expect(view.all(left, DiffSelectors.change).length).toBe(1);
    expect(getComputedStyle(removedChange).backgroundColor).toBe(PageStyle.paintOf(Resources.removedChange, left));
    const removedText: DOMRect = view.box(0, DiffSelectors.lineSpan, 1);
    expect(PageStyle.rem(removedChange.getBoundingClientRect().width - removedText.width / 5)).toBeCloseTo(0, 2);
    expect(PageStyle.rem(removedChange.getBoundingClientRect().right - removedText.right)).toBeCloseTo(0, 2);
    expect(PageStyle.rem(removedChange.getBoundingClientRect().top - view.box(0, DiffSelectors.line, 1).top)).toBe(0);
    const addedChanges: readonly HTMLElement[] = view.all(right, DiffSelectors.change);
    expect(addedChanges.map(t => PageStyle.rem(t.getBoundingClientRect().top - view.box(1, DiffSelectors.line, 1).top))).toEqual([0]);
    expect(getComputedStyle(addedChanges[0] ?? right).backgroundColor).toBe(PageStyle.paintOf(Resources.addedChange, right));
  });

  it("numbers a removed line in the removed color and an added one in the added number color, with a 0.1875rem stripe in the failed or ok status color along the gutter's start edge, leaves unchanged and filler rows plain, and shows no signs outside forced colors", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc", "a\nB\nB2\nc", DiffLayout.SideBySide);
    const removed: string = PageStyle.colorOf(StyleColor.Text, Resources.removedColor, view.pane(0));
    const added: string = PageStyle.colorOf(StyleColor.Text, Resources.addedNumber, view.pane(1));
    const failed: string = PageStyle.colorOf(StyleColor.Text, Resources.removedEdge, view.pane(0));
    const ok: string = PageStyle.colorOf(StyleColor.Text, Resources.addedEdge, view.pane(1));

    expect([view.edge(0, 1), view.edge(1, 1), view.edge(1, 2), view.edge(0, 0), view.edge(0, 2)])
      .toEqual([new GutterEdge(0, 0.188, 0, failed), new GutterEdge(0, 0.188, 0, ok), new GutterEdge(0, 0.188, 0, ok), null, null]);
    expect([view.numberColor(0, 1), view.numberColor(1, 1), view.numberColor(1, 2), view.numberColor(0, 0) === removed, view.numberColor(1, 0) === added])
      .toEqual([removed, added, added, false, false]);
    expect(view.all(view.host, DiffSelectors.sign).map(t => getComputedStyle(t).display)).toEqual(view.all(view.host, DiffSelectors.sign).map(() => "none"));
  });

  it("draws the unchanged-lines band and the hatched filler unbroken from the pane's start edge to its end, across the gutter's padding, in Light, Dark and forced colors", async () => {
    const root: HTMLElement = document.documentElement;
    onTestFinished(() => root.removeAttribute(ThemeMode.attribute));
    const before: readonly string[] = DiffFixture.lines(40);
    const view: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), [...before.slice(0, 20), "new 0", "new 1", ...before.slice(20)].join("\n"), DiffLayout.SideBySide);
    const fold: number = view.kinds(0).indexOf(RowKind.Fold);
    const spacer: number = view.kinds(0).indexOf(RowKind.Spacer);
    const reaches: () => readonly BandReach[] = (): readonly BandReach[] => [view.bandReach(0, fold), view.bandReach(1, fold), view.bandReach(0, spacer)];
    const expected: () => readonly BandReach[] = (): readonly BandReach[] => {
      const band: string = PageStyle.paintOf(DiffValues.foldBackground, view.pane(0));
      const clear: string = PageStyle.paintOf("transparent", view.pane(0));

      return [new BandReach(0, 0, 0, [band, band], false), new BandReach(0, 0, 0, [band, band], false), new BandReach(0, 0, 0, [clear, clear], true)];
    };
    const drawn: unknown[] = [];
    const wanted: unknown[] = [];
    for (const mode of [ThemeMode.light, ThemeMode.dark]) {
      root.setAttribute(ThemeMode.attribute, mode);
      drawn.push(reaches());
      wanted.push(expected());
    }
    await EmulatedMediaFixture.emulateAsync("forced-colors", "active");
    try {
      await DomWait.untilAsync("the system forces its colors", () => matchMedia("(forced-colors: active)").matches);
      drawn.push(reaches());
      wanted.push(expected());
    } finally {
      await EmulatedMediaFixture.resetAsync();
    }

    expect([fold, spacer > fold]).toEqual([0, true]);
    expect(drawn).toEqual(wanted);
  });

  it("numbers an added line in the theme's added number color, the kit's by default, and in the added color where a theme gives none", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb", "a\nB", DiffLayout.SideBySide);
    const pane: HTMLElement = view.pane(1);
    const kit: string = view.numberColor(1, 1);
    const fallback: string = PageStyle.colorOf(StyleColor.Text, Resources.addedColor, pane);
    pane.style.setProperty(DiffValues.addedNumberToken, DiffValues.marker);
    const given: string = view.numberColor(1, 1);
    pane.style.setProperty(DiffValues.addedNumberToken, DiffValues.noValue);
    const none: string = view.numberColor(1, 1);
    pane.style.removeProperty(DiffValues.addedNumberToken);

    expect([given, none, kit, view.numberColor(1, 1)]).toEqual([DiffValues.marker, fallback, PageStyle.colorOf(StyleColor.Text, DiffValues.addedNumberValue, pane), kit]);
    expect([kit === fallback, fallback === DiffValues.marker]).toEqual([false, false]);
  });

  it("shows a changed line's sign when the system forces its colors", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc", "a\nB\nc", DiffLayout.SideBySide);
    const plain: readonly string[] = [view.sign(0, 1), view.sign(1, 1)];
    await EmulatedMediaFixture.emulateAsync("forced-colors", "active");
    try {
      await DomWait.untilAsync("the system forces its colors", () => matchMedia("(forced-colors: active)").matches);

      expect([plain, [view.sign(0, 1), view.sign(1, 1)]]).toEqual([["none -", "none +"], ["inline-block -", "inline-block +"]]);
    } finally {
      await EmulatedMediaFixture.resetAsync();
    }
  });

  it("scrolls the two sides together, either way", async () => {
    const before: readonly string[] = DiffFixture.lines(200);
    const changed: readonly string[] = before.map((t, i) => i % 5 === 0 ? t.toUpperCase() : t);
    const added: readonly string[] = Array.from({ length: 50 }, (_, i) => `new ${i}`);
    const view: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), [...changed.slice(0, 100), ...added, ...changed.slice(100)].join("\n"), DiffLayout.SideBySide);
    const left: HTMLElement = view.one(view.pane(0), DiffSelectors.scroller);
    const right: HTMLElement = view.one(view.pane(1), DiffSelectors.scroller);
    const lineHeight: number = view.box(0, DiffSelectors.line, 0).height;

    right.scrollTop = 140 * lineHeight;
    await DomWait.untilEventAsync("the left pane follows the right", left, DiffValues.scroll, () => left.scrollTop === right.scrollTop);
    await view.stableAsync();
    expect(view.texts(0, DiffSelectors.line)).toContain("line 101");
    left.scrollTop = 20 * lineHeight;
    await DomWait.untilEventAsync("the right pane follows the left", right, DiffValues.scroll, () => right.scrollTop === left.scrollTop);
    expect(right.scrollTop).toBe(left.scrollTop);
  });

  it("keeps the two sides together while either is scrolled by lines and pages from the keyboard, with both carets where they were", async () => {
    const before: readonly string[] = DiffFixture.lines(200);
    const view: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), ["new", ...before.map((t, i) => i % 5 === 0 ? t.toUpperCase() : t)].join("\n"), DiffLayout.SideBySide);
    const scrollers: readonly HTMLElement[] = [0, 1].map(t => view.one(view.pane(t), DiffSelectors.scroller));
    const [left = view.host, right = view.host] = scrollers;
    const tops = (): readonly number[] => scrollers.map(t => t.scrollTop);
    const seen: number[] = [];
    for (const [side, keys] of [[1, ScrollKeys.pageDown], [1, ScrollKeys.lineDown], [0, ScrollKeys.pageDown], [0, ScrollKeys.lineUp]] as const) {
      view.view(side).focus();
      const from: number = left.scrollTop;
      await userEvent.keyboard(keys);
      await DomWait.untilAsync("both sides scroll", () => left.scrollTop !== from && left.scrollTop === right.scrollTop);
      await view.stableAsync();
      expect(new Set(tops()).size).toBe(1);
      seen.push(left.scrollTop - from);
    }

    expect(seen.map(t => Math.sign(t))).toEqual([1, 1, 1, -1]);
    expect([0, 1].map(t => DiffFixture.where(view.view(t).caret()))).toEqual(["0:0", "0:0"]);
  });

  it.each([[0, 1, "key"], [1, 0, "key"], [0, 1, "wheel"], [1, 0, "wheel"]] as const)("loses no step on side %i when side %i's own scroll event comes after the next step of a held %s", async (held, other, way) => {
    const before: readonly string[] = DiffFixture.lines(200);
    const view: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), before.map((t, i) => i % 5 === 0 ? t.toUpperCase() : t).join("\n"), DiffLayout.SideBySide);
    const [lead = view.host, follower = view.host] = [held, other].map(t => view.one(view.pane(t), DiffSelectors.scroller));
    const input: HTMLElement = view.one(view.pane(held), DiffSelectors.input);
    const tell = (scroller: HTMLElement): boolean => scroller.dispatchEvent(new Event("scroll"));
    const line: number = view.box(held, DiffSelectors.line, 0).height;
    const scroll = (): void => {
      if (way === "key")
        ScrollKeys.hold(input);
      else
        lead.scrollTop += line;
    };

    scroll();
    const step: number = lead.scrollTop;
    tell(lead);
    const followed: number = follower.scrollTop;
    scroll();
    tell(follower);
    const kept: number = lead.scrollTop;
    tell(lead);
    await view.stableAsync();

    expect(step).toBeGreaterThan(0);
    expect(followed).toBe(step);
    expect(Math.abs(kept - 2 * step)).toBeLessThan(1);
    expect([lead.scrollTop, follower.scrollTop]).toEqual([kept, kept]);
  });

  it.each([[0, 1], [1, 0]])("keeps a wheel step on side %i's other side, %i, made before the browser tells the scroll of a key", async (held, other) => {
    const before: readonly string[] = DiffFixture.lines(200);
    const view: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), before.map((t, i) => i % 5 === 0 ? t.toUpperCase() : t).join("\n"), DiffLayout.SideBySide);
    const [keyed = view.host, wheeled = view.host] = [held, other].map(t => view.one(view.pane(t), DiffSelectors.scroller));
    const line: number = view.box(held, DiffSelectors.line, 0).height;

    ScrollKeys.hold(view.one(view.pane(held), DiffSelectors.input));
    const followed: number = wheeled.scrollTop;
    wheeled.scrollTop += line;
    for (const scroller of [keyed, wheeled])
      scroller.dispatchEvent(new Event("scroll"));
    await view.stableAsync();

    expect(followed).toBeCloseTo(line, 0);
    expect(keyed.scrollTop).toBeCloseTo(2 * line, 0);
    expect(wheeled.scrollTop).toBe(keyed.scrollTop);
  });

  it.each([0, 1])("keeps the sides level while lines are added at the end of side %i", async side => {
    const before: readonly string[] = DiffFixture.lines(60);
    const view: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), before.map((t, i) => i % 5 === 0 ? t.toUpperCase() : t).join("\n"), DiffLayout.SideBySide);
    view.fixture.componentRef.setInput("originalReadOnly", false);
    const scrollers: readonly HTMLElement[] = [0, 1].map(t => view.one(view.pane(t), DiffSelectors.scroller));
    view.one(view.pane(side), DiffSelectors.input).focus();
    await userEvent.keyboard(navigator.platform.startsWith("Mac") ? "{Meta>}{ArrowDown}{/Meta}" : "{Control>}{End}{/Control}");
    await view.stableAsync();
    const from: number = scrollers[side]?.scrollTop ?? 0;

    for (let count: number = 0; count < 3; count++)
      await userEvent.keyboard("{Enter}");

    await vi.waitFor(() => expect(scrollers[side]?.scrollTop).toBeGreaterThan(from));
    await vi.waitFor(() => expect(scrollers[0]?.scrollTop).toBe(scrollers[1]?.scrollTop));
  });

  it("lines up side by side the lines of a change that share most of their words, with filler rows where one side has more lines, and shows them inline as one block", async () => {
    const original: string = "a\nconst name = read(b);\ngone();\nuse(name, size);\nz";
    const modified: string = "a\nlog();\nflush();\nconst name = await read(b);\nuse(name, size, 2);\nz";
    const view: DiffFixture = await DiffFixture.renderAsync(original, modified, DiffLayout.SideBySide);

    expect(view.texts(0, DiffSelectors.line)).toEqual(["a", "", "", "const name = read(b);", "gone();", "use(name, size);", "z"]);
    expect(view.texts(1, DiffSelectors.line)).toEqual(["a", "log();", "flush();", "const name = await read(b);", "", "use(name, size, 2);", "z"]);
    expect(PageStyle.rem(view.box(0, DiffSelectors.line, 3).top - view.box(1, DiffSelectors.line, 3).top)).toBe(0);
    expect(PageStyle.rem(view.box(0, DiffSelectors.line, 5).top - view.box(1, DiffSelectors.line, 5).top)).toBe(0);
    expect(PageStyle.rem(view.box(0, DiffSelectors.line, 6).top - view.box(1, DiffSelectors.line, 6).top)).toBe(0);
    const inline: DiffFixture = await DiffFixture.renderAsync(original, modified, DiffLayout.Inline);

    expect(inline.texts(0, DiffSelectors.line)).toEqual(["a", "const name = read(b);", "gone();", "use(name, size);", "log();", "flush();", "const name = await read(b);", "use(name, size, 2);", "z"]);
  });

  it("scrolls the two sides sideways together, by scrollbar, wheel, trackpad or a caret moved past the edge, either way, widens a shorter side with empty space and keeps the unchanged-lines labels in view", async () => {
    const before: readonly string[] = DiffFixture.lines(30);
    const original: readonly string[] = before.map((t, i) => i === 3 ? `${t} ${"a".repeat(300)}` : t);
    const modified: readonly string[] = before.map((t, i) => i === 5 ? `${t} ${"b".repeat(400)}` : t);
    const view: DiffFixture = await DiffFixture.renderAsync(original.join("\n"), modified.join("\n"), DiffLayout.SideBySide);
    const left: HTMLElement = view.one(view.pane(0), DiffSelectors.scroller);
    const right: HTMLElement = view.one(view.pane(1), DiffSelectors.scroller);
    const labelOf: (pane: number) => number = (pane: number): number => view.one(view.pane(pane), DiffSelectors.foldLabel).getBoundingClientRect().left;
    const leftLabel: number = labelOf(0);
    const rightLabel: number = labelOf(1);
    const together: (moved: HTMLElement, other: HTMLElement, what: string) => Promise<readonly number[]> = async (moved: HTMLElement, other: HTMLElement, what: string): Promise<readonly number[]> => {
      await DomWait.untilEventAsync(what, other, DiffValues.scroll, () => moved.scrollLeft > 0 && other.scrollLeft === moved.scrollLeft);
      await view.stableAsync();

      return [PageStyle.rem(labelOf(0) - leftLabel), PageStyle.rem(labelOf(1) - rightLabel)];
    };
    const back: () => Promise<void> = async (): Promise<void> => {
      right.scrollLeft = 0;
      await DomWait.untilEventAsync("both sides scroll back", left, DiffValues.scroll, () => left.scrollLeft === 0 && right.scrollLeft === 0);
    };
    const moves: unknown[] = [];

    right.scrollLeft = right.scrollWidth;
    moves.push(await together(right, left, "the shorter left side follows the right's scrollbar to its end"), right.scrollLeft > left.scrollWidth - left.clientWidth - 1);
    await back();
    left.scrollLeft = 120;
    moves.push(await together(left, right, "the right side follows the left's scrollbar"));
    await back();
    await userEvent.wheel(right, { delta: { x: 120 } });
    moves.push(await together(right, left, "the left side follows a wheel on the right"));
    await userEvent.wheel(left, { delta: { x: -60 } });
    await DomWait.untilEventAsync("the right side follows a wheel back on the left", right, DiffValues.scroll, () => right.scrollLeft === left.scrollLeft && left.scrollLeft < 120);
    moves.push(right.scrollLeft === left.scrollLeft);
    await back();
    for (const step of [8, 16, 24, 32])
      await userEvent.wheel(left, { delta: { x: step } });
    moves.push(await together(left, right, "the right side follows a trackpad's pan on the left"));
    await back();
    view.click(1, 5);
    await userEvent.keyboard(DiffPresses.lineEnd);
    moves.push(await together(right, left, "the left side follows the right's caret past its edge"));
    await userEvent.keyboard(DiffPresses.lineStart);
    await DomWait.untilEventAsync("both sides follow the caret back", left, DiffValues.scroll, () => left.scrollLeft === 0 && right.scrollLeft === 0);
    view.click(0, 3);
    await userEvent.keyboard(DiffPresses.lineEnd);
    moves.push(await together(left, right, "the right side follows the left's caret past its edge"));

    expect(moves).toEqual([[0, 0], true, [0, 0], [0, 0], true, [0, 0], [0, 0], [0, 0]]);
  });

  it("gives both sides the wider one's sideways range, so a wheel over a side whose lines all fit scrolls both, keeps them there when the diff widens, and takes them back once the long line is gone", async () => {
    const before: readonly string[] = DiffFixture.lines(6);
    const modified: readonly string[] = before.map((t, i) => i === 3 ? `${t} ${"b".repeat(400)}` : t);
    const view: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), modified.join("\n"), DiffLayout.SideBySide);
    const left: HTMLElement = view.one(view.pane(0), DiffSelectors.scroller);
    const right: HTMLElement = view.one(view.pane(1), DiffSelectors.scroller);
    const ranges: () => readonly number[] = (): readonly number[] => [left, right].map(t => t.scrollWidth - t.clientWidth);
    const first: readonly number[] = ranges();

    await userEvent.wheel(left, { delta: { x: 500 } });
    await DomWait.untilEventAsync("the long side follows a first wheel over the side that fits", right, DiffValues.scroll, () => left.scrollLeft === 500 && right.scrollLeft === 500);
    view.host.style.width = "60rem";
    await DomWait.untilAsync("the diff widens and both ranges shrink", () => ranges().every((t, i) => t < (first[i] ?? 0) - 100));
    await view.stableAsync();
    await NextTask.waitAsync();
    const widened: readonly number[] = [left.scrollLeft, right.scrollLeft];
    const wide: readonly number[] = ranges();
    view.diff.modified.apply(new List<TextEdit>([new TextEdit(new TextRange(new TextPosition(3, 6), new TextPosition(3, 407)), "")]));
    await DomWait.untilAsync("both sides scroll back with the long line gone", () => left.scrollLeft === 0 && right.scrollLeft === 0 && ranges().every(t => t === 0));

    expect(first[1]).toBeGreaterThan(1000);
    expect([Math.abs((first[0] ?? 0) - (first[1] ?? 0)) <= 1, Math.abs((wide[0] ?? 0) - (wide[1] ?? 0)) <= 1, widened]).toEqual([true, true, [500, 500]]);
  });

  it.each(["ltr", "rtl"])("scrolls a side whose lines all fit as far as an indented, colored line of the other side reaches (%s)", async direction => {
    document.documentElement.dir = direction;
    onTestFinished(() => document.documentElement.removeAttribute("dir"));
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb", `a\n    const ${"x".repeat(200)}`, DiffLayout.SideBySide, new KeywordTokenizer());
    const short: HTMLElement = view.one(view.pane(0), DiffSelectors.scroller);
    const long: HTMLElement = view.one(view.pane(1), DiffSelectors.scroller);
    const end: number = long.scrollWidth - long.clientWidth;
    long.scrollLeft = direction === "rtl" ? -end : end;
    await DomWait.untilEventAsync("the short side follows", short, DiffValues.scroll, () => short.scrollLeft !== 0);

    expect(end).toBeGreaterThan(500);
    expect(Math.abs(short.scrollLeft - long.scrollLeft)).toBeLessThanOrEqual(1);
  });

  it("shows the pointer cursor over the whole unchanged-lines band, from the pane's start edge to its end, since a click anywhere on it shows the lines", async () => {
    const before: readonly string[] = DiffFixture.lines(40);
    const view: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), [...before.slice(0, 20), "new 0", ...before.slice(20)].join("\n"), DiffLayout.SideBySide);
    const cursors: (pane: number) => readonly string[] = (pane: number): readonly string[] => {
      const scroller: HTMLElement = view.one(view.pane(pane), DiffSelectors.scroller);
      const band: DOMRect = view.lineNumber(pane, view.kinds(pane).indexOf(RowKind.Fold)).getBoundingClientRect();
      const start: number = scroller.getBoundingClientRect().left;

      return [1, band.width - 2, band.width + 2, band.width + 20, scroller.clientWidth / 2, scroller.clientWidth - 2]
        .map(t => getComputedStyle(document.elementFromPoint(start + t, band.top + band.height / 2) ?? document.body).cursor);
    };

    expect([cursors(0), cursors(1)]).toEqual(Array.from({ length: 2 }, () => Array.from({ length: 6 }, () => "pointer")));
  });

  it("shows inline the removed lines, highlighted, above the lines that replace them, and puts a click on them at the next line", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nconst b\nc\nd\ne", "a\nconst B\nB2\nc\ne", DiffLayout.Inline, new KeywordTokenizer());

    expect(view.all(view.host, DiffSelectors.pane).length).toBe(1);
    expect(view.texts(0, DiffSelectors.line)).toEqual(["a", "const b", "const B", "B2", "c", "d", "e"]);
    expect(view.numbers(0)).toEqual(["1|1|", "2||-", "|2|+", "|3|+", "3|4|", "4||-", "5|5|"]);
    const columns: readonly HTMLElement[] = view.all(view.pane(0), DiffSelectors.number);
    const firstRight: number = columns[0]?.getBoundingClientRect().right ?? 0;
    const secondRight: number = columns[1]?.getBoundingClientRect().right ?? 0;
    expect(PageStyle.rem(secondRight - firstRight)).toBeGreaterThan(0);
    for (let row: number = 0; row < 7; row++) {
      expect(PageStyle.rem((columns[row * 2]?.getBoundingClientRect().right ?? 0) - firstRight)).toBe(0);
      expect(PageStyle.rem((columns[row * 2 + 1]?.getBoundingClientRect().right ?? 0) - secondRight)).toBe(0);
      expect(PageStyle.rem(view.box(0, DiffSelectors.line, row).left - view.box(0, DiffSelectors.line, 0).left)).toBe(0);
    }
    expect(view.kinds(0)).toEqual([RowKind.Plain, RowKind.Removed, RowKind.Added, RowKind.Added, RowKind.Plain, RowKind.Removed, RowKind.Plain]);
    expect(view.texts(0, DiffSelectors.keywordToken)).toEqual(["const", "const"]);
    expect(view.all(view.pane(0), DiffSelectors.change).length).toBe(2);

    view.click(0, 5);
    expect(DiffFixture.where(view.view(0).caret())).toBe("4:0");
    view.click(0, 2);
    expect(DiffFixture.where(view.view(0).caret())).toBe("1:0");
  });

  it("collapses long unchanged regions on both sides to a row, and opens one on both sides by a click or when the caret moves into it", async () => {
    const before: readonly string[] = DiffFixture.lines(40);
    const view: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), before.map((t, i) => i === 20 ? "changed" : t).join("\n"), DiffLayout.SideBySide);
    const context: readonly string[] = ["line 17", "line 18", "line 19"];
    const after: readonly string[] = ["line 21", "line 22", "line 23"];

    expect(view.texts(0, DiffSelectors.line)).toEqual(["Show 17 unchanged lines", ...context, "line 20", ...after, "Show 16 unchanged lines"]);
    expect(view.texts(1, DiffSelectors.line)).toEqual(["Show 17 unchanged lines", ...context, "changed", ...after, "Show 16 unchanged lines"]);
    expect(view.numbers(0)).toEqual(["|", "18|", "19|", "20|", "21|-", "22|", "23|", "24|", "|"]);
    expect(view.toggles(0)).toEqual(["chevron_right", "", "", "", "", "", "", "", "chevron_right"]);
    expect(view.kinds(1)).toEqual([RowKind.Fold, RowKind.Plain, RowKind.Plain, RowKind.Plain, RowKind.Added, RowKind.Plain, RowKind.Plain, RowKind.Plain, RowKind.Fold]);
    expect(PageStyle.rem(view.box(1, DiffSelectors.line, 8).top - view.box(0, DiffSelectors.line, 8).top)).toBe(0);
    const collapsed: HTMLElement = view.one(view.pane(0), DiffSelectors.lineFold);
    expect(getComputedStyle(collapsed).color).toBe(PageStyle.colorOf(StyleColor.Text, DiffValues.mutedText, view.pane(0)));
    expect(getComputedStyle(view.one(view.pane(0), DiffSelectors.rowFold)).backgroundColor).toBe(PageStyle.paintOf(DiffValues.foldBackground, view.pane(0)));

    view.click(1, 0);
    await view.stableAsync();
    expect(view.texts(0, DiffSelectors.line).slice(0, 2)).toEqual(["line 0", "line 1"]);
    expect(view.texts(1, DiffSelectors.line).slice(0, 2)).toEqual(["line 0", "line 1"]);
    expect(view.all(view.host, DiffSelectors.lineFold).length).toBe(2);
    expect(view.toggles(1).slice(0, 2)).toEqual(["expand_more", ""]);
    view.one(view.pane(1), DiffSelectors.foldIcon).dispatchEvent(new MouseEvent(DiffValues.mouseDown, { bubbles: true, cancelable: true, button: 0 }));
    await view.stableAsync();
    expect(view.texts(0, DiffSelectors.line)[0]).toBe("Show 17 unchanged lines");
    expect(view.all(view.host, DiffSelectors.lineFold).length).toBe(4);
    view.click(0, 0);
    await view.stableAsync();

    const hidden: TextPosition = new TextPosition(30, 0);
    view.view(1).select(new List<TextSelection>([new TextSelection(hidden, hidden)]));
    await view.stableAsync();
    expect(view.all(view.host, DiffSelectors.lineFold).length).toBe(0);
  });

  it("collapses long unchanged regions inline too, around the removed and added lines", async () => {
    const before: readonly string[] = DiffFixture.lines(40);
    const view: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), before.map((t, i) => i === 20 ? "changed" : t).join("\n"), DiffLayout.Inline);

    expect(view.numbers(0)).toEqual(["||", "18|18|", "19|19|", "20|20|", "21||-", "|21|+", "22|22|", "23|23|", "24|24|", "||"]);
    view.click(0, 9);
    await view.stableAsync();
    expect(view.texts(0, DiffSelectors.line).at(-1)).toBe("line 39");
    expect(view.all(view.host, DiffSelectors.lineFold).length).toBe(1);
  });

  it("highlights the removed lines inline in the background only to a margin past the last one in view, or past the original line at the view's end, and goes on only as the view moves down",
    async () => {
      DiffFixture.useSettings({ [DiffEditorSettings.minimumHiddenLines.id]: 100_000 });
      const removed: readonly string[] = Array.from({ length: 3_000 }, (_, i) => `${RemovedChainTokenizer.PREFIX}${i}`);
      const added: readonly string[] = Array.from({ length: 100 }, (_, i) => `added ${i}`);
      const kept: readonly string[] = DiffFixture.lines(20_000);
      const tokenizer: RemovedChainTokenizer = new RemovedChainTokenizer();
      const view: DiffFixture = await DiffFixture.renderAsync([...removed, ...kept].join("\n"), [...added, ...kept].join("\n"), DiffLayout.Inline, tokenizer);
      const rows: readonly string[] = [...removed, ...added, ...kept];
      const originalLineAt: (line: number) => number = line => line === 0 ? 0 : line < added.length ? removed.length : line - added.length + removed.length;
      const scroller: HTMLElement = view.one(view.pane(0), DiffSelectors.scroller);
      const lineHeight: number = view.box(0, DiffSelectors.line, 0).height;
      const ends: number[] = [];
      const reached: number[] = [];

      for (const row of [0, 3_010, 8_000, 2_000]) {
        scroller.scrollTop = row * lineHeight;
        await DomWait.untilAsync(`the view shows row ${row}`, () => view.texts(0, DiffSelectors.line).includes(rows[row] ?? ""));
        const end: number = Math.max(ends.at(-1) ?? 0, originalLineAt(view.view(0).viewEnd()) + view.view(0).viewEndRows() + Resources.highlightAheadLines);
        ends.push(end);
        await tokenizer.reachedAsync(end);
        for (let turn: number = 0; turn < 10; turn++)
          await NextTask.waitAsync();
        reached.push(tokenizer.reached);
      }

      expect(ends[0]).toBeLessThan(removed.length);
      expect(reached).toEqual(ends);
    });

  it("searches the modified text inline, marking matches only on its own lines", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("foo x\nfoo", "foo y\nfoo", DiffLayout.Inline);
    view.view(0).focus();
    await userEvent.keyboard(navigator.platform.startsWith(DiffValues.macPlatform) ? DiffPresses.macFind : DiffPresses.find);
    await view.stableAsync();
    await userEvent.type(view.one(view.host, DiffSelectors.findField), "foo");

    const matches: readonly HTMLElement[] = view.all(view.host, DiffSelectors.match);
    expect(matches.length).toBe(2);
    expect(matches.map(t => PageStyle.rem(t.getBoundingClientRect().top - view.box(0, DiffSelectors.line, 1).top))).toEqual([0, 1.25]);
  });

  it("puts a click on the filler rows after the last line at that line's end", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc", "ab", DiffLayout.SideBySide);

    expect(view.kinds(1)).toEqual([RowKind.Added, RowKind.Spacer, RowKind.Spacer]);
    view.click(1, 2);
    expect(DiffFixture.where(view.view(1).caret())).toBe("0:2");
  });

  it("steps through the changes with Alt and Down or Up on either side, naming each, and leaves other keys to the code view", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc\nd\ne\nf\ng", "a\nB\nB2\nc\ne\nf\nG", DiffLayout.SideBySide);
    view.view(1).focus();

    await userEvent.keyboard(DiffPresses.otherModifiers);
    expect(view.status).toBe("");
    const start: TextPosition = new TextPosition(0, 0);
    view.view(1).select(new List<TextSelection>([new TextSelection(start, start)]));
    const composing: KeyboardEvent = new KeyboardEvent(DiffValues.keyDown, { key: DiffPresses.arrowDown, code: DiffPresses.arrowDown, altKey: true, isComposing: true, bubbles: true, cancelable: true });
    view.host.querySelectorAll<HTMLElement>(DiffSelectors.input)[1]?.dispatchEvent(composing);
    expect([composing.defaultPrevented, DiffFixture.where(view.view(1).caret()), view.status]).toEqual([false, "0:0", ""]);

    await userEvent.keyboard(DiffPresses.nextChange);
    await view.stableAsync();
    expect(DiffFixture.where(view.view(1).caret())).toBe("1:0");
    expect(view.status).toBe("Change 1 of 3, 1 line removed, 2 added");
    await userEvent.keyboard(DiffPresses.nextChange);
    await view.stableAsync();
    expect(DiffFixture.where(view.view(1).caret())).toBe("4:0");
    expect(view.status).toBe("Change 2 of 3, 1 line removed");
    expect(PageStyle.rem(view.one(view.pane(1), DiffSelectors.caret).getBoundingClientRect().top - view.box(1, DiffSelectors.line, 5).top)).toBe(0);
    await userEvent.keyboard(DiffPresses.previousChange);
    expect([DiffFixture.where(view.view(1).caret()), view.status]).toEqual(["1:0", "Change 1 of 3, 1 line removed, 2 added"]);

    view.view(0).focus();
    await userEvent.keyboard(DiffPresses.nextChange);
    expect(DiffFixture.where(view.view(0).caret())).toBe("1:0");
    expect(view.view(0).hasFocus()).toBe(true);
    expect(view.status).toBe("Change 1 of 3, 1 line removed, 2 added");
  });

  it("shows the change it steps to when the view had no focus", async () => {
    DiffFixture.useSettings({ [DiffEditorSettings.minimumHiddenLines.id]: 1_000 });
    const lines: readonly string[] = DiffFixture.lines(300);
    const view: DiffFixture = await DiffFixture.renderAsync(lines.join("\n"), lines.with(250, "changed").join("\n"), DiffLayout.SideBySide);

    view.fixture.componentInstance.nextChange();
    await view.stableAsync();
    await new Promise<number>(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await view.stableAsync();

    expect([DiffFixture.where(view.view(1).caret()), view.view(1).hasFocus()]).toEqual(["250:0", true]);
    const scroller: DOMRect = view.one(view.pane(1), DiffSelectors.scroller).getBoundingClientRect();
    const changed: DOMRect = view.box(1, DiffSelectors.line, view.texts(1, DiffSelectors.line).indexOf("changed"));
    expect(changed.top >= scroller.top && changed.bottom <= scroller.bottom).toBe(true);
  });

  it("names added-only changes, steps inline to a removal past the last line, and says when there are no changes", async () => {
    const added: DiffFixture = await DiffFixture.renderAsync("a", "a\nb", DiffLayout.SideBySide);
    added.view(1).focus();
    await userEvent.keyboard(DiffPresses.previousChange);
    expect(added.status).toBe("Change 1 of 1, 1 line added");
    added.fixture.destroy();

    const removed: DiffFixture = await DiffFixture.renderAsync("a\nb\nc", "a", DiffLayout.Inline);
    removed.view(0).focus();
    await userEvent.keyboard(DiffPresses.nextChange);
    expect(DiffFixture.where(removed.view(0).caret())).toBe("0:0");
    expect(removed.status).toBe("Change 1 of 1, 2 lines removed");
    removed.fixture.destroy();

    const same: DiffFixture = await DiffFixture.renderAsync("a", "a", DiffLayout.SideBySide);
    same.view(1).focus();
    await userEvent.keyboard(DiffPresses.nextChange);
    expect(same.status).toBe("No changes");
  });

  it("steps on from a change past a side's last line, around to the first one and back, on either side", async () => {
    for (const [original, modified, pane] of [["old\nkeep\ngone", "new\nkeep", 1], ["old\nkeep", "new\nkeep\nadded", 0]] as const) {
      const view: DiffFixture = await DiffFixture.renderAsync(original, modified, DiffLayout.SideBySide);
      const seen: string[] = [];
      view.view(pane).focus();
      for (const keys of [DiffPresses.nextChange, DiffPresses.nextChange, DiffPresses.previousChange, DiffPresses.previousChange, DiffPresses.nextChange, DiffPresses.nextChange]) {
        await userEvent.keyboard(keys);
        seen.push(`${DiffFixture.where(view.view(pane).caret())} ${view.status.slice(0, "Change 1".length)}`);
      }

      expect(seen).toEqual(["1:0 Change 2", "0:0 Change 1", "1:0 Change 2", "0:0 Change 1", "1:0 Change 2", "0:0 Change 1"]);
      view.fixture.destroy();
    }
  });

  it("steps to each of two changes at a side's last line, and from the caret again once it moved", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\ngone\nkeep\nend", "a\nkeep", DiffLayout.SideBySide);
    view.view(1).focus();

    const seen: string[] = [];
    for (const keys of [DiffPresses.nextChange, DiffPresses.nextChange, DiffPresses.nextChange]) {
      await userEvent.keyboard(keys);
      seen.push(`${DiffFixture.where(view.view(1).caret())} ${view.status.slice(0, "Change 1".length)}`);
    }
    const start: TextPosition = new TextPosition(0, 0);
    view.view(1).select(new List<TextSelection>([new TextSelection(start, start)]));
    await userEvent.keyboard(DiffPresses.previousChange);

    expect(seen).toEqual(["1:0 Change 1", "1:0 Change 2", "1:0 Change 1"]);
    expect(view.status.slice(0, "Change 2".length)).toBe("Change 2");
  });

  it("steps from the caret again after a step on the other side, and after the caret left the step's place and came back", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("old\nkeep\ngone", "new\nkeep", DiffLayout.SideBySide);
    const last: IReadOnlyList<TextSelection> = new List<TextSelection>([new TextSelection(new TextPosition(1, 0))]);
    const seen: string[] = [];
    const stepAsync: (pane: number) => Promise<void> = async t => {
      view.view(t).focus();
      await userEvent.keyboard(DiffPresses.nextChange);
      seen.push(`${DiffFixture.where(view.view(t).caret())} ${view.status.slice(0, "Change 1".length)}`);
    };

    await stepAsync(0);
    view.view(1).select(last);
    await stepAsync(1);
    view.view(1).select(new List<TextSelection>([new TextSelection(new TextPosition(0, 0))]));
    view.view(1).select(last);
    await stepAsync(1);
    await stepAsync(1);

    expect(seen).toEqual(["2:0 Change 2", "1:0 Change 2", "1:0 Change 2", "0:0 Change 1"]);
  });

  it("follows edits to the modified text, dropping the marks of changes that are gone", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\na b", "a\na X\nb", DiffLayout.SideBySide);

    expect(view.kinds(1)).toEqual([RowKind.Plain, RowKind.Added, RowKind.Added]);
    expect(view.all(view.pane(1), DiffSelectors.change).length).toBe(1);
    expect(view.all(view.pane(0), DiffSelectors.change).length).toBe(0);
    view.diff.modified.apply(new List<TextEdit>([new TextEdit(TextRange.of(1, 2, 2, 0), "")]));
    await view.diff.settledAsync();
    await view.stableAsync();

    expect(view.kinds(0)).toEqual([RowKind.Plain, RowKind.Plain]);
    expect(view.kinds(1)).toEqual([RowKind.Plain, RowKind.Plain]);
    expect(view.all(view.host, DiffSelectors.change).length).toBe(0);
  });

  it("diffs in a worker, marking an edit at once and every change when the result lands", async () => {
    using runner = DiffWorker.create();
    const held: HeldRunner = new HeldRunner(runner);
    held.release();
    const original: string[] = [...DiffFixture.lines(100001)];
    const modified: string[] = [...original];
    modified[1] = "changed";
    const view: DiffFixture = await DiffFixture.renderAsync(original.join("\n"), modified.join("\n"), DiffLayout.SideBySide, null, held);

    held.hold();
    view.diff.modified.apply(new List<TextEdit>([new TextEdit(TextRange.of(3, 0, 3, 4), "edited")]));
    await view.stableAsync();
    expect([view.diff.pending, view.kinds(1)[3]]).toEqual([true, RowKind.Added]);
    held.release();
    await view.diff.settledAsync();
    await view.stableAsync();

    expect(runner.usesWorker).toBe(true);

    expect(view.kinds(0).slice(0, 5)).toEqual([RowKind.Plain, RowKind.Removed, RowKind.Plain, RowKind.Removed, RowKind.Plain]);
    expect(view.kinds(1).slice(0, 5)).toEqual([RowKind.Plain, RowKind.Added, RowKind.Plain, RowKind.Added, RowKind.Plain]);
  });

  it("shows the two texts inline while the view is narrower than the breakpoint and side by side once it is wider", async () => {
    DiffFixture.useSettings({ [DiffEditorSettings.inlineBreakpoint.id]: 30 });
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb", "a\nc", DiffLayout.Automatic);

    expect([view.panes, view.fixture.componentInstance.inline()]).toEqual([2, false]);
    view.host.style.width = "29rem";
    await DomWait.untilAsync("the view turns inline", () => view.panes === 1);
    expect(view.host.classList.contains(DiffEditorClasses.inline)).toBe(true);
    expect(view.texts(0, DiffSelectors.line)).toEqual(["a", "b", "c"]);
    view.host.style.width = "31rem";
    await DomWait.untilAsync("the view turns side by side", () => view.panes === 2);
    expect(PageStyle.rem(view.pane(1).getBoundingClientRect().left - view.pane(0).getBoundingClientRect().right)).toBeCloseTo(0, 1);
    view.fixture.componentRef.setInput(DiffInputs.layout, DiffLayout.SideBySide);
    view.host.style.width = "20rem";
    await view.stableAsync();
    expect(view.panes).toBe(2);
  });

  it.each<[string, Readonly<Record<string, string>>, number]>([
    ["narrower than the breakpoint", { width: "39rem" }, 1],
    ["a quarter of a pixel narrower", { width: "calc(40rem - 0.25px)" }, 1],
    ["narrower without its padding and border", { width: "41rem", padding: "0 0.5rem", border: "0.0625rem solid" }, 1],
    ["as wide as the breakpoint", { width: "40rem" }, 2],
    ["as wide without its padding and border", { width: "41.125rem", padding: "0 0.5rem", border: "0.0625rem solid" }, 2]
  ])("has its layout as soon as it is rendered, before anything is painted, keeps it, and takes it again after a resize, in a view %s", async (_case, styles, panes) => {
    DiffFixture.useSettings({ [DiffEditorSettings.inlineBreakpoint.id]: 40 });
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText("a\nb"), TextDocument.fromText("a\nc"));
    await diff.settledAsync();

    const view: DiffFixture = DiffFixture.open(diff, DiffLayout.Automatic, null, {}, styles);
    const first: number = view.panes;
    await new Promise<number>(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await view.stableAsync();
    expect([first, view.panes]).toEqual([panes, panes]);

    view.host.style.width = panes === 1 ? "60rem" : "20rem";
    await DomWait.untilAsync("the view takes the other layout", () => view.panes !== panes);
    view.host.style.width = styles["width"] ?? "";
    await DomWait.untilAsync("the view takes its own layout again", () => view.panes === panes);
  });

  it("opens side by side while it is hidden, and takes the layout of its width once it shows", async () => {
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText("a\nb"), TextDocument.fromText("a\nc"));
    await diff.settledAsync();
    const view: DiffFixture = DiffFixture.open(diff, DiffLayout.Automatic, null, {}, { display: "none" });
    await view.stableAsync();
    expect(view.panes).toBe(2);

    view.host.style.display = "";

    await DomWait.untilAsync("the view turns inline", () => view.panes === 1);
  });

  it("keeps the original read-only by default, and lets a person edit it with its own undo when asked", async () => {
    const locked: DiffFixture = await DiffFixture.renderAsync("a\nb", "a\nc", DiffLayout.SideBySide);
    locked.view(0).focus();
    await userEvent.keyboard("x");
    expect(locked.diff.original.lineText(0)).toBe("a");
    locked.fixture.destroy();

    const open: DiffFixture = await DiffFixture.renderAsync("a\nb", "a\nc", DiffLayout.SideBySide, null, undefined, { [DiffInputs.originalReadOnly]: false });
    const own: UndoHistory = new UndoHistory(open.diff.original);
    open.fixture.componentRef.setInput(DiffInputs.originalHistory, own);
    await open.stableAsync();
    const start: TextPosition = new TextPosition(1, 1);
    open.view(0).select(new List<TextSelection>([new TextSelection(start, start)]));
    open.view(0).focus();
    await userEvent.keyboard("x");
    await open.diff.settledAsync();
    await open.stableAsync();

    expect([open.diff.original.lineText(1), own.canUndo]).toEqual(["bx", true]);
    expect(open.kinds(0)).toEqual([RowKind.Plain, RowKind.Removed]);
  });

  it("folds with the context and the fewest hidden lines the settings give, and compares by word only within their limit, following a change", async () => {
    const before: readonly string[] = DiffFixture.lines(20);
    const changed: string = before.map((t, i) => i === 10 ? "line 10!" : t).join("\n");
    DiffFixture.useSettings({ [DiffEditorSettings.contextLines.id]: 1, [DiffEditorSettings.minimumHiddenLines.id]: 8, [DiffEditorSettings.characterDiffLimit.id]: 4 });
    const tight: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), changed, DiffLayout.SideBySide);

    expect(tight.texts(0, DiffSelectors.line)).toEqual(["Show 9 unchanged lines", "line 9", "line 10", "line 11", "Show 8 unchanged lines"]);
    expect([tight.diff.characterDiffLimit, tight.all(tight.host, DiffSelectors.change).length]).toEqual([4, 0]);
    DiffFixture.useSettings({ [DiffEditorSettings.contextLines.id]: 1, [DiffEditorSettings.minimumHiddenLines.id]: 9 });
    await tight.stableAsync();
    await tight.diff.settledAsync();
    await tight.stableAsync();

    expect(tight.diff.characterDiffLimit).toBe(20000);

    expect(tight.texts(0, DiffSelectors.line)).toEqual(["Show 9 unchanged lines", "line 9", "line 10", "line 11", ...before.slice(12)]);
    expect(tight.all(tight.host, DiffSelectors.change).length).toBe(1);
  });

  it("marks only the lines whose text changed in a block moved a level deeper, and every line of it once its setting shows whitespace changes", async () => {
    const before: string = ["open();", "one();", "two();", "three();", "four();", "close();"].join("\n");
    const after: string = ["open();", "  one();", "  second();", "  three();", "  fourth();", "close();"].join("\n");
    const view: DiffFixture = await DiffFixture.renderAsync(before, after, DiffLayout.SideBySide);
    const hidden: readonly (readonly string[])[] = [view.kinds(0), view.kinds(1), view.texts(1, DiffSelectors.line)];

    DiffFixture.useSettings({ [DiffEditorSettings.showWhitespaceChanges.id]: true });
    await view.stableAsync();
    await view.diff.settledAsync();
    await view.stableAsync();

    expect(hidden).toEqual([
      [RowKind.Plain, RowKind.Plain, RowKind.Removed, RowKind.Plain, RowKind.Removed, RowKind.Plain],
      [RowKind.Plain, RowKind.Plain, RowKind.Added, RowKind.Plain, RowKind.Added, RowKind.Plain],
      after.split("\n")
    ]);
    expect(view.kinds(1)).toEqual([RowKind.Plain, RowKind.Added, RowKind.Added, RowKind.Added, RowKind.Added, RowKind.Plain]);
  });

  it("shows inline a block moved a level deeper once, as the modified text has it, with only the lines whose text changed removed and added", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("open();\none();\ntwo();\nclose();", "open();\n  one();\n  second();\nclose();", DiffLayout.Inline);

    expect(view.texts(0, DiffSelectors.line)).toEqual(["open();", "  one();", "two();", "  second();", "close();"]);
    expect(view.kinds(0)).toEqual([RowKind.Plain, RowKind.Plain, RowKind.Removed, RowKind.Added, RowKind.Plain]);
    expect(view.numbers(0)).toEqual(["1|1|", "2|2|", "3||-", "|3|+", "4|4|"]);
  });

  it("folds lines that differ only in their indentation on both sides, and shows each side's own text once opened", async () => {
    const before: readonly string[] = DiffFixture.lines(20);
    const after: readonly string[] = before.map((t, i) => i === 19 ? "changed" : `  ${t}`);
    const view: DiffFixture = await DiffFixture.renderAsync(before.join("\n"), after.join("\n"), DiffLayout.SideBySide);
    const folded: readonly (string | undefined)[] = [view.texts(0, DiffSelectors.line)[0], view.texts(1, DiffSelectors.line)[0]];
    view.click(1, 0);
    await view.stableAsync();

    expect(folded).toEqual(["Show 16 unchanged lines", "Show 16 unchanged lines"]);
    expect([view.texts(0, DiffSelectors.line).slice(0, 2), view.texts(1, DiffSelectors.line).slice(0, 2)]).toEqual([before.slice(0, 2), after.slice(0, 2)]);
  });

  it("says above its panes that only whitespace changed, and drops that once its setting shows those changes", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb", "  a\nb", DiffLayout.SideBySide);
    const note: HTMLElement = view.one(view.host, DiffSelectors.whitespace);
    const said: string = note.textContent;
    const gaps: readonly number[] = [note.getBoundingClientRect().top - view.host.getBoundingClientRect().top,
      view.pane(1).getBoundingClientRect().top - note.getBoundingClientRect().bottom, note.getBoundingClientRect().width - view.host.getBoundingClientRect().width];
    view.view(1).focus();
    await userEvent.keyboard(DiffPresses.nextChange);
    const announced: string = view.status;

    DiffFixture.useSettings({ [DiffEditorSettings.showWhitespaceChanges.id]: true });
    await view.stableAsync();
    await view.diff.settledAsync();
    await view.stableAsync();

    expect([said, announced]).toEqual(["Only whitespace at the start or end of lines changed.", "Only whitespace at the start or end of lines changed."]);
    expect(gaps).toEqual([0, 0, 0]);
    expect([view.all(view.host, DiffSelectors.whitespace).length, view.kinds(1)]).toEqual([0, [RowKind.Added, RowKind.Plain]]);
  });

  it("binds its commands to Alt with Down and Up in a diff view only, and runs them from a person's own key", async () => {
    const registries: DiffEditorRegistries = TestBed.inject(DiffEditorRegistries);
    const outside: CommandContext = new CommandContext(registries.registries, new ConditionValues(registries.registries.conditions), new EditorFeatureSet(), null, 0, 0);
    const inside: ConditionValues = new ConditionValues(registries.registries.conditions);
    inside.set(DiffEditorFeatures.inDiffEditor, true);
    for (const conditions of [inside, outside.conditions])
      conditions.set(CoreConditions.platform, DiffValues.linux);

    expect(registries.registries.settings.all().where(t => DiffEditorSettings.all.any(s => s.id === t.id)).select(t => [t.id, t.defaultValue]).toArray())
      .toEqual(DiffEditorSettings.all.select(t => [t.id, t.defaultValue]).toArray());
    expect([DiffEditorCommands.nextChange.id, DiffEditorCommands.previousChange.id].map(t => registries.registries.keyBindings.keyOf(t, inside)))
      .toEqual([DiffPresses.nextChangeKey, DiffPresses.previousChangeKey]);
    expect([registries.registries.keyBindings.keyOf(DiffEditorCommands.nextChange.id, outside.conditions),
      registries.registries.commands.run(DiffEditorCommands.nextChange.id, outside)]).toEqual([null, false]);

    TestBed.inject(CodeEditorRegistries).registries.keyBindings.setUserRules(new List<IKeyBindingRule>([new KeyBindingRule(DiffEditorCommands.nextChange.id, DiffPresses.ownKey)]));
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc\nd\ne", "a\nB\nc\nd\nE", DiffLayout.SideBySide);
    view.view(1).focus();
    await userEvent.keyboard(DiffPresses.ownPress);
    await view.stableAsync();

    expect([DiffFixture.where(view.view(1).caret()), view.diff.modified.lineText(0)]).toEqual(["1:0", "a"]);
  });

  it("runs its own command from a key sequence pressed in a pane, through the dispatcher the panes share, and tells its owner the pending chord", async () => {
    TestBed.inject(CodeEditorRegistries).registries.keyBindings.setUserRules(new List<IKeyBindingRule>([new KeyBindingRule(DiffEditorCommands.nextChange.id, DiffPresses.sequenceKey)]));
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc\nd\ne", "a\nB\nc\nd\nE", DiffLayout.SideBySide);
    const pendings: (string | null)[] = [];
    view.fixture.componentInstance.keySequencePending.subscribe(t => pendings.push(t));
    view.view(1).focus();

    await userEvent.keyboard(DiffPresses.sequencePress);
    await view.stableAsync();
    TestBed.inject(CodeEditorRegistries).registries.keyBindings.setUserRules(new List<IKeyBindingRule>());

    expect([DiffFixture.where(view.view(1).caret()), view.diff.modified.lineText(0)]).toEqual(["1:0", "a"]);
    expect(pendings).toEqual([navigator.platform.startsWith("Mac") ? "⌃K" : "Ctrl+K", null]);
  });

  it("runs its own keys pressed outside its panes too, through the same dispatcher", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc\nd\ne", "a\nB\nc\nd\nE", DiffLayout.SideBySide);
    const press: KeyboardEvent = new KeyboardEvent("keydown", { key: "ArrowDown", code: "ArrowDown", altKey: true, bubbles: true, cancelable: true });

    view.host.dispatchEvent(press);
    await view.stableAsync();

    expect([press.defaultPrevented, DiffFixture.where(view.view(1).caret())]).toEqual([true, "1:0"]);
  });

  it("steps to the next and the previous change by its commands too, saying whether there was one", async () => {
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc\nd\ne", "a\nB\nc\nd\nE", DiffLayout.SideBySide);
    const same: DiffFixture = await DiffFixture.renderAsync("a", "a", DiffLayout.SideBySide);

    expect(view.fixture.componentInstance.nextChange()).toBe(true);
    expect(DiffFixture.where(view.view(1).caret())).toBe("1:0");
    expect(view.fixture.componentInstance.nextChange()).toBe(true);
    expect(DiffFixture.where(view.view(1).caret())).toBe("4:0");
    expect(view.fixture.componentInstance.previousChange()).toBe(true);
    expect(DiffFixture.where(view.view(1).caret())).toBe("1:0");
    expect([same.fixture.componentInstance.nextChange(), same.fixture.componentInstance.previousChange()]).toEqual([false, false]);
    await same.stableAsync();
    expect(same.status).toBe("No changes");
  });

  it("settles the colors of a removed line inline once the background tokenizing of the original reaches it", async () => {
    const original: readonly string[] = ["/*", ...Array.from({ length: 199_999 }, (_, i) => `const value${i} = ${i};`)];
    const modified: readonly string[] = [...original.slice(0, 5), "added", ...original.slice(5, 150_000), ...original.slice(150_001)];
    let clock: number = performance.now();
    const now: MockInstance<() => number> = vi.spyOn(performance, "now").mockImplementation(() => clock += 0.00004);
    try {
      const view: DiffFixture = await DiffFixture.renderAsync(original.join("\n"), modified.join("\n"), DiffLayout.Inline, new CommentTokenizer());
      const removed = (): readonly string[] =>
        [...(view.all(view.pane(0), DiffSelectors.line)[view.kinds(0).indexOf(RowKind.Removed)]?.children ?? [])].map(t => t.className);

      await DomWait.untilAsync("the removed line is tokenized as a comment", () => removed().join() === CodeEditorClasses.token(BuiltInTokenTypes.comment.id));
      expect(removed()).toEqual([CodeEditorClasses.token(BuiltInTokenTypes.comment.id)]);
      expect(view.texts(0, DiffSelectors.line)).toContain("const value149998 = 149998;");
    } finally {
      now.mockRestore();
    }
  });

  it("draws a host's bars above their changes on either side, keeps the two sides aligned row for row, and emits a click on a bar's action with its change", async () => {
    const stage: CodeBarAction = new CodeBarAction("stage", "Stage");
    const revert: CodeBarAction = new CodeBarAction("revert", "Revert", "undo");
    const was: DiffBar = new DiffBar(DiffSide.Original, "Was", null, new List<CodeBarAction>());
    const now: DiffBar = new DiffBar(DiffSide.Modified, "Now", null, new List<CodeBarAction>([stage, revert]));
    const added: DiffBar = new DiffBar(DiffSide.Modified, "Added", null, new List<CodeBarAction>([stage]));
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc", "a\nB\nc\nd", DiffLayout.SideBySide, null, undefined,
      { [DiffInputs.bars]: new ChangeBars([was, now], [added]) });
    const clicks: DiffBarActionEvent[] = [];
    view.fixture.componentInstance.barAction.subscribe(t => clicks.push(t));

    expect(view.kinds(0)).toEqual([RowKind.Plain, RowKind.Bar, RowKind.Removed, RowKind.Plain, RowKind.Spacer, RowKind.Spacer]);
    expect(view.kinds(1)).toEqual([RowKind.Plain, RowKind.Bar, RowKind.Added, RowKind.Plain, RowKind.Bar, RowKind.Added]);
    for (let row: number = 0; row < 6; row++)
      expect(PageStyle.rem(view.box(1, DiffSelectors.row, row).top - view.box(0, DiffSelectors.row, row).top)).toBe(0);
    const left: readonly HTMLElement[] = view.all(view.pane(0), DiffSelectors.bar);
    const right: readonly HTMLElement[] = view.all(view.pane(1), DiffSelectors.bar);
    expect([left, right].map(t => t.map(u => view.one(u, DiffSelectors.barNote).textContent))).toEqual([["Was"], ["Now", "Added"]]);
    const placed: readonly BarPlace[] = [new BarPlace(left[0], 0, 1), new BarPlace(right[0], 1, 1), new BarPlace(right[1], 1, 4)];
    expect(placed.map(t => PageStyle.rem((t.bar?.getBoundingClientRect().top ?? Number.NaN) - view.box(t.pane, DiffSelectors.row, t.row).top)))
      .toEqual([0, 0, 0]);
    expect(right.map(t => view.all(t, DiffSelectors.barAction).map(u => u.textContent))).toEqual([["Stage", "undoRevert"], ["Stage"]]);

    view.all(right[0] ?? view.host, DiffSelectors.barAction)[1]?.click();
    view.all(right[1] ?? view.host, DiffSelectors.barAction)[0]?.click();
    expect(clicks.map(t => [t.change.index, t.bar, t.action])).toEqual([[0, now, revert], [1, added, stage]]);
  });

  it("draws every bar of a change inline above the change, the original side's first", async () => {
    const was: DiffBar = new DiffBar(DiffSide.Original, "Was", null, new List<CodeBarAction>());
    const now: DiffBar = new DiffBar(DiffSide.Modified, "Now", null, new List<CodeBarAction>());
    const added: DiffBar = new DiffBar(DiffSide.Modified, "Added", null, new List<CodeBarAction>());
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc", "a\nB\nc\nd", DiffLayout.Inline, null, undefined,
      { [DiffInputs.bars]: new ChangeBars([was, now], [added]) });

    expect(view.kinds(0)).toEqual([RowKind.Plain, RowKind.Bar, RowKind.Bar, RowKind.Removed, RowKind.Added, RowKind.Plain, RowKind.Bar, RowKind.Added]);
    const bars: readonly HTMLElement[] = view.all(view.pane(0), DiffSelectors.bar);
    expect(bars.map(t => view.one(t, DiffSelectors.barNote).textContent)).toEqual(["Was", "Now", "Added"]);
    expect(bars.map((t, i) => PageStyle.rem(t.getBoundingClientRect().top - view.box(0, DiffSelectors.row, [1, 2, 6][i] ?? 0).top))).toEqual([0, 0, 0]);
  });

  it("asks for the bars again when the diff or the bars change, and draws none without them", async () => {
    const now: DiffBar = new DiffBar(DiffSide.Modified, "First", null, new List<CodeBarAction>());
    const added: DiffBar = new DiffBar(DiffSide.Modified, "Second", null, new List<CodeBarAction>());
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc", "a\nB\nc\nd", DiffLayout.SideBySide, null, undefined,
      { [DiffInputs.bars]: new ChangeBars([now], [added]) });

    expect(view.texts(1, DiffSelectors.barNote)).toEqual(["First", "Second"]);
    view.diff.modified.apply(new List<TextEdit>([new TextEdit(TextRange.of(1, 0, 1, 1), "b")]));
    await view.diff.settledAsync();
    await view.stableAsync();
    expect(view.kinds(1)).toEqual([RowKind.Plain, RowKind.Plain, RowKind.Plain, RowKind.Bar, RowKind.Added]);
    expect(view.kinds(0)).toEqual([RowKind.Plain, RowKind.Plain, RowKind.Plain, RowKind.Spacer, RowKind.Spacer]);
    expect(view.texts(1, DiffSelectors.barNote)).toEqual(["First"]);
    view.fixture.componentRef.setInput(DiffInputs.bars, null);
    await view.stableAsync();
    expect([view.kinds(0), view.kinds(1)]).toEqual([[RowKind.Plain, RowKind.Plain, RowKind.Plain, RowKind.Spacer],
      [RowKind.Plain, RowKind.Plain, RowKind.Plain, RowKind.Added]]);
    expect(view.all(view.host, DiffSelectors.bar).length).toBe(0);
  });

  it("reports a click on a bar drawn before the diff changed with the change and the bar it was drawn for", async () => {
    const stage: CodeBarAction = new CodeBarAction("stage", "Stage");
    const first: DiffBar = new DiffBar(DiffSide.Modified, "First", null, new List<CodeBarAction>([stage]));
    const second: DiffBar = new DiffBar(DiffSide.Modified, "Second", null, new List<CodeBarAction>([stage]));
    const view: DiffFixture = await DiffFixture.renderAsync("a\nb\nc\nd", "a\nB\nc\nD", DiffLayout.SideBySide, null, undefined,
      { [DiffInputs.bars]: new ChangeBars([first], [second]) });
    const clicks: DiffBarActionEvent[] = [];
    view.fixture.componentInstance.barAction.subscribe(t => clicks.push(t));
    const drawn: readonly CodeBar[] = view.view(1).decorations().selectMany(t => t.rows).where((t): t is CodeBar => t instanceof CodeBar).toArray();

    view.diff.modified.apply(new List<TextEdit>([new TextEdit(TextRange.of(1, 0, 1, 1), "b")]));
    await view.diff.settledAsync();
    await view.stableAsync();
    expect([view.diff.changes.select(t => t.modifiedStart).toArray(), view.texts(1, DiffSelectors.barNote)]).toEqual([[3], ["First"]]);
    for (const bar of drawn)
      view.view(1).barAction.emit(new CodeBarActionEvent(bar, stage));
    expect(clicks.map(t => [t.change.index, t.change.modifiedStart, t.bar, t.action])).toEqual([[0, 1, first, stage], [1, 3, second, stage]]);
  });
});
