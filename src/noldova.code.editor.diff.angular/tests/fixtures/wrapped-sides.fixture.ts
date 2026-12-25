/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { DiffFixture } from "./diff.fixture.ts";
import { DiffSelectors } from "./diff-selectors.fixture.ts";
import { DomWait } from "./dom-wait.fixture.ts";
import { PageStyle } from "./page-style.fixture.ts";

export class WrappedSides {
  public static readonly words: string = Array.from({ length: 12 }, (_, i) => `word${i}`).join(" ");

  public static uneven(view: DiffFixture): readonly string[] {
    const left: readonly HTMLElement[] = view.all(view.pane(0), DiffSelectors.line);
    const right: readonly HTMLElement[] = view.all(view.pane(1), DiffSelectors.line);
    const uneven: string[] = left.length === right.length ? [] : [`${left.length} rows beside ${right.length}`];
    left.forEach((t, i) => {
      const apart: number = PageStyle.rem(t.getBoundingClientRect().top - (right[i]?.getBoundingClientRect().top ?? Number.NaN));
      if (apart !== 0)
        uneven.push(`row ${i} is ${apart} apart`);
    });

    return uneven;
  }

  public static startRows(view: DiffFixture, pane: number): ReadonlyMap<string, number> {
    const starts: Map<string, number> = new Map<string, number>();
    view.all(view.pane(pane), DiffSelectors.lineNumber).forEach((t, i) => {
      const number: string = view.one(t, DiffSelectors.number).textContent;
      if (number !== "")
        starts.set(number, i);
    });

    return starts;
  }

  public static textOf(view: DiffFixture, pane: number, line: number): string {
    const starts: ReadonlyMap<string, number> = WrappedSides.startRows(view, pane);
    const texts: readonly string[] = view.texts(pane, DiffSelectors.line);

    return texts.slice(starts.get(String(line + 1)), starts.get(String(line + 2)) ?? texts.length).join("");
  }

  public static scrollers(view: DiffFixture): readonly HTMLElement[] {
    return view.all(view.host, DiffSelectors.scroller);
  }

  public static topTexts(view: DiffFixture): readonly string[] {
    return WrappedSides.scrollers(view).map((t, i) => {
      const top: number = t.getBoundingClientRect().top;

      return view.all(view.pane(i), DiffSelectors.line).find(u => Math.abs(u.getBoundingClientRect().top - top) < 1)?.textContent ?? "";
    });
  }

  public static rowsAbove(view: DiffFixture, number: string): readonly number[] {
    return WrappedSides.scrollers(view).map((t, i) => {
      const box: DOMRect = view.box(i, DiffSelectors.line, WrappedSides.startRows(view, i).get(number) ?? 0);

      return Math.round((box.top - t.getBoundingClientRect().top) / box.height);
    });
  }

  public static async scrollToRowAsync(view: DiffFixture, row: number): Promise<void> {
    const height: number = view.box(0, DiffSelectors.line, 0).height;
    WrappedSides.scrollers(view).forEach(t => {
      t.scrollTop = row * height;
    });
    await WrappedSides.settledAsync(view);
  }

  public static scrollInSteps(view: DiffFixture, pane: number, rows: number, step: number): void {
    const scroller: HTMLElement = view.one(view.pane(pane), DiffSelectors.scroller);
    const steps: number = Math.round(rows * view.box(0, DiffSelectors.line, 0).height / step);
    for (let count: number = 0; count < steps; count++) {
      scroller.scrollTop += step;
      scroller.dispatchEvent(new Event("scroll"));
    }
  }

  public static async settledAsync(view: DiffFixture): Promise<void> {
    for (let frame: number = 0; frame < 3; frame++) {
      await view.stableAsync();
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
    await view.stableAsync();
  }

  public static async wrapAsync(view: DiffFixture, wrap: boolean = true): Promise<void> {
    view.fixture.componentRef.setInput("wrap", wrap);
    await WrappedSides.settledAsync(view);
  }

  public static async resizeAsync(view: DiffFixture, width: string): Promise<void> {
    const shown: string = WrappedSides.drawn(view);
    view.host.style.width = width;
    await DomWait.untilAsync("a side wraps at its new width", () => WrappedSides.drawn(view) !== shown);
    await WrappedSides.settledAsync(view);
  }

  private static drawn(view: DiffFixture): string {
    return Array.from({ length: view.panes }, (_, i) => view.texts(i, DiffSelectors.line)).flat().join("\n");
  }
}
