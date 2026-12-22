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
    return [0, 1].flatMap(t => view.texts(t, DiffSelectors.line)).join("\n");
  }
}
