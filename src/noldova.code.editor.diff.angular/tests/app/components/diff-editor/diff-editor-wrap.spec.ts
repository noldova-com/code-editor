/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextEdit, TextRange } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it, onTestFinished } from "vitest";

import { DiffLayout } from "../../../../src/app/enums/diff-layout.ts";
import { DiffFixture } from "../../../fixtures/diff.fixture.ts";
import { DiffSelectors } from "../../../fixtures/diff-selectors.fixture.ts";
import { DiffValues } from "../../../fixtures/diff-values.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { RowKind } from "../../../fixtures/row-kind.fixture.ts";
import { ThemeMode } from "../../../fixtures/theme-mode.fixture.ts";
import { WrappedSides } from "../../../fixtures/wrapped-sides.fixture.ts";

const LONG: string = WrappedSides.words;
const BEFORE: string = ["a", LONG, `old ${LONG} ${LONG} ${LONG}`, "same", `gone ${LONG}`, "tail", LONG].join("\n");
const AFTER: string = ["a", LONG, "new", `added ${LONG}`, "same", "tail", LONG].join("\n");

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
});
