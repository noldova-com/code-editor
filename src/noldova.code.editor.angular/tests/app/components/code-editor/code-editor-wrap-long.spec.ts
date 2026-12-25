/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { effect, Injector } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { TextEdit, TextPosition, TextRange, TextSelection } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { WrapFixture } from "../../../fixtures/wrap.fixture.ts";

const CARET: string = ".nol-code-editor-caret";

describe("CodeEditorComponent with wrapped lines in a long document", () => {
  it("keeps the first line in view exactly there while a long document is broken in slices, also when the width changes in between, and ends at the full height", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 12_000 }, (_, i) => `${i} ${WrapFixture.words}`).join("\n"));
    const lineHeight: number = view.lineBox(0).height;
    await view.scrollToAsync(9_000 * lineHeight + 7);
    const placeOf: () => string = () => {
      const row: number = view.texts(".nol-code-editor-number").indexOf("9001");

      return row < 0 ? "gone" : String(Math.round(view.lineBox(row).top - view.scroller.getBoundingClientRect().top));
    };
    const places: string[] = [placeOf()];
    view.fixture.componentRef.setInput("wrap", true);
    const watchAsync = async (until: () => boolean): Promise<void> => {
      while (!until()) {
        await EditorFixture.nextFrameAsync();
        places.push(placeOf());
      }
    };
    await watchAsync(() => view.editor.wrappedLines().size > 0);
    view.host.style.width = "14rem";
    await watchAsync(() => view.editor.wrappedLines().size === 12_000);
    await view.stableAsync();
    places.push(placeOf());
    const rows: number = [...view.editor.wrappedLines().values()].reduce((sum, t) => sum + t, 0);

    expect([...new Set(places)]).toEqual(["-7"]);
    expect(Math.abs(view.scroller.scrollHeight - rows * lineHeight)).toBeLessThan(2 * lineHeight);
  });

  it("shows the caret on its own row the first time, before the rest of a long document is broken: at the text's end, on a line far down and one row up", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 12_000 }, (_, i) => `${i} ${WrapFixture.words}`).join("\n"));
    view.editor.focus();
    const isInView: () => boolean = () => {
      const caret: DOMRect = view.one(CARET).getBoundingClientRect();
      const box: DOMRect = view.scroller.getBoundingClientRect();

      return caret.top >= box.top - 1 && caret.bottom <= box.bottom + 1;
    };
    const shown: boolean[] = [];
    const left: number[] = [];
    const lineHeight: number = view.lineBox(0).height;
    // Nothing is awaited up to the last of these, so no background slice can run in between.
    view.fixture.componentRef.setInput("wrap", true);
    view.fixture.detectChanges();
    for (const line of [11_999, 6_000, 11_999]) {
      view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(line, view.document.lineText(line).length))]));
      view.fixture.detectChanges();
      shown.push(isInView());
      left.push(Math.round((view.scroller.scrollHeight - view.scroller.clientHeight - view.scroller.scrollTop) / lineHeight));
    }
    const broken: number = view.editor.wrappedLines().size;
    await userEvent.keyboard("{ArrowUp}");
    await view.stableAsync();
    shown.push(isInView());
    const caret: TextPosition = view.editor.caret();
    await DomWait.untilAsync("every line is broken", () => view.editor.wrappedLines().size === 12_000);
    await view.stableAsync();
    shown.push(isInView());

    expect(broken).toBeGreaterThan(0);
    expect(broken).toBeLessThan(12_000);
    expect(shown).toEqual([true, true, true, true, true]);
    expect([left[0], left[2]]).toEqual([0, 0]);
    expect(caret.line).toBe(11_999);
    expect(caret.column).toBeLessThan(view.document.lineText(11_999).length);
  });

  it("keeps the first row in view cut where a scroll left it once the rest of a long document is broken", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 12_000 }, (_, i) => `${i} ${WrapFixture.words}`).join("\n"));
    await view.scrollToAsync(9_000 * view.lineBox(0).height);
    const placeOf: () => number = () => Math.round(view.lineBox(view.texts(".nol-code-editor-number").indexOf("9001")).top - view.scroller.getBoundingClientRect().top);
    view.fixture.componentRef.setInput("wrap", true);
    view.fixture.detectChanges();
    view.scroller.scrollTop += 7;
    const places: number[] = [placeOf()];
    const lines: ReadonlyMap<number, number> = view.editor.wrappedLines();
    await DomWait.untilAsync("every line is broken", () => view.editor.wrappedLines().size === 12_000);
    await view.stableAsync();
    places.push(placeOf());

    expect([lines.size < 12_000, lines.has(9_000)]).toEqual([true, true]);
    expect(places).toEqual([-7, -7]);
  });

  it("goes on from the row in view while a person scrolls and the rest of a long document is broken, also after the width changes", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 40_000 }, (_, i) => `${i} ${WrapFixture.words}`).join("\n"));
    const lineHeight: number = view.lineBox(0).height;
    await view.scrollToAsync(30_000 * lineHeight);
    const rowOf: () => number = () => {
      const row: number = view.texts(".nol-code-editor-number").indexOf("30001");

      return row < 0 ? Number.NaN : Math.round((view.lineBox(row).top - view.scroller.getBoundingClientRect().top) / lineHeight);
    };
    const rows: number[] = [];
    let steps: number = 0;
    const scrollAsync = async (until: () => boolean): Promise<void> => {
      while (!until()) {
        view.scroller.scrollTop += steps % 8 < 4 ? lineHeight : -lineHeight;
        steps++;
        await new Promise<void>(resolve => {
          const channel: MessageChannel = new MessageChannel();
          channel.port1.onmessage = () => {
            channel.port1.close();
            resolve();
          };
          channel.port2.postMessage(null);
        });
      }
      while (steps % 8 !== 0) {
        view.scroller.scrollTop += steps % 8 < 4 ? lineHeight : -lineHeight;
        steps++;
      }
      await view.stableAsync();
      rows.push(rowOf());
    };
    view.fixture.componentRef.setInput("wrap", true);
    view.fixture.detectChanges();
    await scrollAsync(() => view.editor.wrappedLines().size === 40_000);
    view.host.style.width = "14rem";
    const wide: ReadonlyMap<number, number> = view.editor.wrappedLines();
    while (view.editor.wrappedLines() === wide)
      await EditorFixture.nextFrameAsync();
    view.fixture.detectChanges();
    await scrollAsync(() => view.editor.wrappedLines().size === 40_000);

    expect(steps).toBeGreaterThan(8);
    expect(rows).toEqual([0, 0]);
  });

  it("goes on from the row in view when a person scrolls after the last lines are broken and before they are drawn", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 12_000 }, (_, i) => `${i} ${WrapFixture.words}`).join("\n"));
    const lineHeight: number = view.lineBox(0).height;
    await view.scrollToAsync(9_000 * lineHeight);
    let scrolls: number = 0;
    // An effect runs after the lines are broken and before the view draws them.
    effect(() => {
      if (view.editor.wrappedLines().size < 12_000 || scrolls > 0)
        return;
      scrolls++;
      view.scroller.scrollTop -= 2 * lineHeight;
      view.scroller.dispatchEvent(new Event("scroll"));
    }, { injector: TestBed.inject(Injector) });
    view.fixture.componentRef.setInput("wrap", true);
    await DomWait.untilAsync("every line is broken", () => scrolls > 0);
    await view.stableAsync();
    const row: number = view.texts(".nol-code-editor-number").indexOf("9001");

    expect(row).toBeGreaterThanOrEqual(0);
    expect(Math.round((view.lineBox(row).top - view.scroller.getBoundingClientRect().top) / lineHeight)).toBe(2);
  });

  it("shows the line a person jumped to when a long document's lines are broken before the browser tells of the jump", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 12_000 }, (_, i) => `${i} ${WrapFixture.words}`).join("\n"));
    const lineHeight: number = view.lineBox(0).height;
    await view.scrollToAsync(100 * lineHeight);
    // Nothing is awaited in between, so the browser hasn't told of the jump when the lines are broken.
    view.scroller.scrollTop = 8_000 * lineHeight;
    view.fixture.componentRef.setInput("wrap", true);
    view.fixture.detectChanges();
    const placeOf: () => number = () => {
      const row: number = view.texts(".nol-code-editor-number").indexOf("8001");

      return row < 0 ? Number.NaN : Math.round(view.lineBox(row).top - view.scroller.getBoundingClientRect().top);
    };
    const places: number[] = [placeOf()];
    while (view.editor.wrappedLines().size < 12_000)
      await EditorFixture.nextFrameAsync();
    await view.stableAsync();
    places.push(placeOf());

    expect(places).toEqual([0, 0]);
  });

  it("holds the first line in view when lines above it are pasted and broken later, and lets a scroll the browser hasn't told of yet win", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 300 }, (_, i) => `${i} ${WrapFixture.words}`).join("\n"));
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const lineHeight: number = view.lineBox(0).height;
    await view.scrollToAsync(1_000 * lineHeight);
    const tops: string[] = [];
    for (const scrolled of [0, 5]) {
      view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(0, 0, 0, 0), `${WrapFixture.words}\n`.repeat(11_000))]));
      await view.stableAsync();
      view.scroller.scrollTop += scrolled * lineHeight;
      const lines: number = view.document.lineCount;
      const shown: number = view.scroller.scrollTop;
      await EditorFixture.nextFrameAsync();
      const before: string = wrapped.topText;
      await DomWait.untilAsync("every line is broken", () => view.editor.wrappedLines().size === lines);
      await wrapped.settledAsync();
      tops.push(before === "" ? "no text" : String(before === wrapped.topText && shown > 0));
    }

    expect(tops).toEqual(["true", "true"]);
  });
});
