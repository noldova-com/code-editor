/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextDocument, TextEdit, TextPosition, TextRange, TextSelection } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { CodeDecorations } from "../../../../src/app/models/decorations/code-decorations.ts";
import { CodeGutterMarker } from "../../../../src/app/models/decorations/code-gutter-marker.ts";
import { CodeLineDecoration } from "../../../../src/app/models/decorations/code-line-decoration.ts";
import { CodeRangeDecoration } from "../../../../src/app/models/decorations/code-range-decoration.ts";
import { CodeFold } from "../../../../src/app/models/folding/code-fold.ts";
import { CodeEmbeddedLines } from "../../../../src/app/models/rows/code-embedded-lines.ts";
import type { CodeInsertedRows } from "../../../../src/app/models/rows/code-inserted-rows.ts";
import { CodeSpacer } from "../../../../src/app/models/rows/code-spacer.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { KeptTopCase } from "../../../fixtures/kept-top-case.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { RenderOptions } from "../../../fixtures/render-options.fixture.ts";
import { TypedTokenizer } from "../../../fixtures/typed-tokenizer.fixture.ts";
import { WrapFixture } from "../../../fixtures/wrap.fixture.ts";

const MOD: string = navigator.platform.startsWith("Mac") ? "Meta" : "Control";
const SELECTION: string = ".nol-code-editor-selection";
const MATCH: string = ".nol-code-editor-match";
const CARET: string = ".nol-code-editor-caret";
const KEPT_TOPS: readonly KeptTopCase[] = [
  new KeptTopCase("nothing at the first row", 0, 3, 0),
  new KeptTopCase("the text at the top", 50, 7, 56)
];

describe("CodeEditorComponent with wrapped lines", () => {
  it("draws a line wider than the view on several rows of one height, broken after spaces, numbered on the first, without scrolling sideways, and on one row again when off", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`${WrapFixture.words}\nshort`);
    expect(view.texts(".nol-code-editor-line")).toEqual([WrapFixture.words, "short"]);
    const wide: number = view.scroller.scrollWidth - view.scroller.clientWidth;

    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const rows: readonly string[] = wrapped.rowsOf(0);

    expect(wide).toBeGreaterThan(0);
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.join("")).toBe(WrapFixture.words);
    expect(rows.slice(0, -1).filter(t => !t.endsWith(" "))).toEqual([]);
    expect(wrapped.numbers).toEqual(["1", ...rows.slice(1).map(() => ""), "2"]);
    expect([wrapped.overflows(), wrapped.unevenRows()]).toEqual([[], []]);
    expect(view.scroller.scrollWidth).toBe(view.scroller.clientWidth);
    expect(view.editor.ownSidewaysRange()).toBe(0);
    expect([...view.editor.wrappedLines()]).toEqual([[0, rows.length]]);

    await wrapped.wrapAsync(false);
    expect(wrapped.texts).toEqual([WrapFixture.words, "short"]);
    expect(view.scroller.scrollWidth - view.scroller.clientWidth).toBe(wide);
    expect([...view.editor.wrappedLines()]).toEqual([]);
  });

  it("keeps every row inside the view for tabs, wide characters, emoji and one long word", async () => {
    const lines: readonly string[] = ["\tone\ttwo\tthree\tfour\tfive\tsix\tseven\teight", "漢字".repeat(40), "\u{1f600}".repeat(40), "x".repeat(150)];
    const view: EditorFixture = await EditorFixture.renderAsync(lines.join("\n"));
    view.host.style.height = "40rem";
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);

    expect(lines.map((_, i) => wrapped.rowsOf(i).join(""))).toEqual(lines);
    expect(lines.map((_, i) => wrapped.rowsOf(i).length > 1)).toEqual([true, true, true, true]);
    expect([wrapped.overflows(), wrapped.unevenRows()]).toEqual([[], []]);
  });

  it("draws a selection over every row of a wrapped line, copies it without a line break, and puts the caret where a row is pressed, also past its end", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`${WrapFixture.words}\nshort`);
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const [first = "", second = ""] = wrapped.rowsOf(0);
    const start: number = first.length;
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 5), new TextPosition(0, start + 3))]));
    await view.stableAsync();

    expect(wrapped.shapes(SELECTION)).toEqual([`0: 5-${first.length}`, "1: 0-3"]);
    expect(wrapped.caretAt()).toBe("1: 3");
    const copied: DataTransfer = new DataTransfer();
    view.input.dispatchEvent(new ClipboardEvent("copy", { clipboardData: copied, bubbles: true, cancelable: true }));
    expect(copied.getData("text/plain")).toBe(WrapFixture.words.slice(5, start + 3));

    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 0), new TextPosition(1, 2))]));
    await view.stableAsync();
    const last: string = wrapped.rowsOf(0).at(-1) ?? "";
    const count: number = wrapped.rowsOf(0).length;
    expect(wrapped.shapes(SELECTION).slice(-2)).toEqual([`${count - 1}: 0-${last.length + 1}`, `${count}: 0-2`]);

    expect(wrapped.press(1, view.columnLeft(1, 4) + 1)).toEqual(new TextPosition(0, start + 4));
    await view.stableAsync();
    expect(wrapped.caretAt()).toBe("1: 4");
    expect(wrapped.press(1, view.scroller.getBoundingClientRect().left + view.scroller.clientWidth - 1)).toEqual(new TextPosition(0, start + second.length - 1));
    expect(wrapped.press(count - 1, view.scroller.getBoundingClientRect().left + view.scroller.clientWidth - 1)).toEqual(new TextPosition(0, WrapFixture.words.length));
  });

  it("moves the caret by rows with Up and Down and to the whole line's ends with Home and End", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`${WrapFixture.words}\nshort`);
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const starts: readonly number[] = wrapped.rowsOf(0).map((_, i, all) => all.slice(0, i).join("").length);
    view.editor.focus();
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 4))]));

    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(view.editor.caret()).toEqual(new TextPosition(0, (starts[2] ?? 0) + 4));
    await userEvent.keyboard("{ArrowUp}");
    expect(view.editor.caret()).toEqual(new TextPosition(0, (starts[1] ?? 0) + 4));
    await userEvent.keyboard("{ArrowDown}".repeat(starts.length - 1));
    expect(view.editor.caret()).toEqual(new TextPosition(1, 4));
    await userEvent.keyboard("{ArrowUp}{End}");
    expect(view.editor.caret()).toEqual(new TextPosition(0, WrapFixture.words.length));
    await userEvent.keyboard("{Home}");
    expect(view.editor.caret()).toEqual(new TextPosition(0, 0));
    await wrapped.wrapAsync(false);
    await userEvent.keyboard("{ArrowDown}");
    expect(view.editor.caret()).toEqual(new TextPosition(1, 0));
  });

  it("wraps a line again as it's typed in, and shows the caret's row when it was out of view", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(["short", ...Array.from({ length: 30 }, () => WrapFixture.words)].join("\n"));
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    view.editor.focus();
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 5))]));
    await userEvent.keyboard(" and then enough words to wrap this line");
    await wrapped.settledAsync();
    const typed: readonly string[] = wrapped.rowsOf(0);

    expect(typed.length).toBeGreaterThan(1);
    expect(typed.join("")).toBe("short and then enough words to wrap this line");
    view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(0, 5, 0, 45), "")]));
    await wrapped.settledAsync();
    expect(wrapped.rowsOf(0)).toEqual(["short"]);

    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(20, WrapFixture.words.length))]));
    await wrapped.settledAsync();
    const caret: DOMRect = view.one(CARET).getBoundingClientRect();
    const box: DOMRect = view.scroller.getBoundingClientRect();
    expect([caret.top >= box.top, caret.bottom <= box.bottom + 1, view.scroller.scrollLeft]).toEqual([true, true, 0]);
  });

  it("marks a match on each row it reaches", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`${"x".repeat(100)}\nshort`);
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const [first = "", second = ""] = wrapped.rowsOf(0);
    view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(0, first.length - 2, 0, first.length + 3), "found")]));
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, first.length - 2), new TextPosition(0, first.length + 3))]));
    view.editor.focus();
    await userEvent.keyboard(`{${MOD}>}f{/${MOD}}`);
    await DomWait.untilAsync("the match is marked", () => view.all(MATCH).length > 0);

    expect(second.length).toBe(first.length);
    expect(wrapped.shapes(MATCH)).toEqual([`0: ${first.length - 2}-${first.length}`, "1: 0-3"]);
  });

  it("colors every row of a line in the line's own colors, splits a highlighted range between rows, and keeps the sign, the fold toggle and the buttons on the first", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`${WrapFixture.words}\nb\nc`, new RenderOptions(new TypedTokenizer(["keyword", "string"])));
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    view.fixture.componentRef.setInput("folds", new List<CodeFold>([new CodeFold(0, 2, false)]));
    view.fixture.componentRef.setInput("decorations", new List<CodeDecorations>([new CodeDecorations()]));
    await wrapped.settledAsync();
    const [first = ""] = wrapped.rowsOf(0);
    const count: number = wrapped.rowsOf(0).length;
    view.fixture.componentRef.setInput("decorations", new List<CodeDecorations>([new CodeDecorations(
      new List<CodeLineDecoration>([new CodeLineDecoration(0, 1, "rgb(1, 2, 3)")]),
      new List<CodeRangeDecoration>([new CodeRangeDecoration(TextRange.of(0, first.length - 2, 0, first.length + 3), "rgb(4, 5, 6)")]),
      new List<CodeGutterMarker>([new CodeGutterMarker(0, "+", "rgb(7, 8, 9)", "rgb(10, 11, 12)")]))]));
    await wrapped.settledAsync();

    expect(wrapped.rowsOf(0).length).toBe(count);
    const rows: readonly number[] = Array.from({ length: count }, (_, i) => i);
    expect(view.all(".nol-code-editor-row").map(t => t.querySelectorAll(".nol-code-editor-paint").length)).toEqual([...rows.map(() => 1), 0, 0]);
    expect(view.texts(".nol-code-editor-sign")).toEqual(["+", ...rows.map(() => ""), ""]);
    expect(view.all(".nol-code-editor-line-number").map(t => t.querySelectorAll(".nol-code-editor-edge").length)).toEqual([...rows.map(() => 1), 0, 0]);
    expect(view.all(".nol-code-editor-line-number").map(t => t.querySelectorAll(".nol-code-editor-fold-icon").length)).toEqual([1, ...rows.map(() => 0), 0]);
    const changes: readonly DOMRect[] = view.all(".nol-code-editor-change").map(t => t.getBoundingClientRect());
    expect(changes.map(t => PageStyle.rem(t.top - view.lineBox(0).top))).toEqual([0, 1.125]);
    expect(PageStyle.rem((changes[1]?.left ?? Number.NaN) - view.columnLeft(1, 0))).toBe(0);
    expect(EditorFixture.kindsAt(view, 0).slice(0, 2)).toEqual(["nol-code-editor-token-keyword", "nol-code-editor-token-string"]);
    expect(EditorFixture.kindsAt(view, 1)).toEqual(["nol-code-editor-plain"]);

    view.fixture.componentRef.setInput("folds", new List<CodeFold>([new CodeFold(0, 2, true)]));
    await wrapped.settledAsync();
    expect(wrapped.texts.length).toBe(2);
    expect(wrapped.texts.at(-1)).toBe("c");
  });

  it("wraps another document's embedded lines too, numbered on their first row, and leaves blank rows as they are", async () => {
    const other: TextDocument = TextDocument.fromText(`gone\n${WrapFixture.words}`);
    const view: EditorFixture = await EditorFixture.renderAsync("a\nb");
    view.fixture.componentRef.setInput("decorations", new List<CodeDecorations>([new CodeDecorations(new List<CodeLineDecoration>(), new List<CodeRangeDecoration>(), new List<CodeGutterMarker>(),
      new List<CodeInsertedRows>([new CodeEmbeddedLines(1, other, 0, 2), new CodeSpacer(2, 2)]))]));
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const count: number = wrapped.texts.length - 5;

    expect(count).toBeGreaterThan(3);
    expect(wrapped.texts.slice(0, 2)).toEqual(["a", "gone"]);
    expect(wrapped.texts.slice(2, 2 + count).join("")).toBe(WrapFixture.words);
    expect(wrapped.texts.slice(-3)).toEqual(["b", "", ""]);
    expect(wrapped.numbers).toEqual(["1", "1", "2", ...Array.from({ length: count - 1 }, () => ""), "2", "", ""]);
    expect([wrapped.overflows(), wrapped.unevenRows()]).toEqual([[], []]);
  });

  it("gives a line the least rows a host asks for, blank past its text, where a press puts the caret at the line's end", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("ab\ncd");
    view.fixture.componentRef.setInput("leastRows", new Map<number, number>([[0, 3]]));
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);

    for (const wrap of [true, false]) {
      await wrapped.wrapAsync(wrap);
      expect(wrapped.texts).toEqual(["ab", "", "", "cd"]);
      expect(wrapped.numbers).toEqual(["1", "", "", "2"]);
      expect(wrapped.press(2, view.scroller.getBoundingClientRect().right - 20)).toEqual(new TextPosition(0, 2));
      view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 0), new TextPosition(1, 1))]));
      await view.stableAsync();
      expect(wrapped.shapes(SELECTION)).toEqual(["0: 0-3", "3: 0-1"]);
    }
    expect([...view.editor.wrappedLines()]).toEqual([]);
  });

  it("keeps the line at the top of the view there when wrapping goes on or off or the view gets narrower, and follows a scroll after it", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 200 }, (_, i) => `${i} ${WrapFixture.words}`).join("\n"));
    const lineHeight: number = view.lineBox(0).height;
    await view.scrollToAsync(100 * lineHeight);
    const topOf: (line: number) => number = line => {
      const row: number = view.texts(".nol-code-editor-number").indexOf(String(line + 1));

      return PageStyle.rem(view.lineBox(row).top - view.scroller.getBoundingClientRect().top);
    };
    const tops: number[] = [topOf(100)];
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    tops.push(topOf(100));
    await wrapped.resizeAsync("14rem");
    tops.push(topOf(100));
    await wrapped.wrapAsync(false);
    tops.push(topOf(100));

    expect(tops).toEqual([0, 0, 0, 0]);
    await wrapped.wrapAsync(true);
    await view.scrollToAsync(view.scroller.scrollTop + 40 * lineHeight);
    const shown: number = view.scroller.scrollTop;
    view.fixture.componentRef.setInput("leastRows", new Map<number, number>([[199, 40]]));
    await wrapped.settledAsync();
    expect(view.scroller.scrollTop).toBe(shown);
  });

  it("keeps the words at the top in view through several widths while the top is inside one line of many rows", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 3000 }, (_, i) => `w${i}.`).join(" "));
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    await view.scrollToAsync(80 * view.lineBox(0).height);
    const first: string = wrapped.topText.split(" ")[0] ?? "";
    const tops: string[] = [];
    for (const width of ["30rem", "17rem", "25rem", "14rem"]) {
      await wrapped.resizeAsync(width);
      tops.push(wrapped.topText);
    }

    expect(first).toMatch(/^w\d{3,}\.$/u);
    expect(tops.map(t => t.split(" ").includes(first))).toEqual([true, true, true, true]);
  });

  it("shows another document where the view is scrolled to, not at the line kept for the one before it, wrapping or not", async () => {
    for (const wrap of [true, false]) {
      const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 200 }, () => WrapFixture.words).join("\n"));
      const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
      await view.scrollToAsync(300 * view.lineBox(0).height);
      await wrapped.resizeAsync("14rem");
      await wrapped.wrapAsync(wrap);
      const shown: number = view.scroller.scrollTop;
      view.fixture.componentRef.setInput("document", TextDocument.fromText(Array.from({ length: 5000 }, (_, i) => `line ${i}`).join("\n")));
      await wrapped.settledAsync();

      expect(shown).toBeGreaterThan(0);
      expect(view.scroller.scrollTop).toBe(shown);
      expect(wrapped.topText).toBe(`line ${Math.round(shown / view.lineBox(0).height)}`);
      view.fixture.destroy();
    }
  });

  it("gives way to a scroll the browser hasn't told of yet when the rows change", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 200 }, () => WrapFixture.words).join("\n"));
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const lineHeight: number = view.lineBox(0).height;
    await view.scrollToAsync(300 * lineHeight);
    await wrapped.resizeAsync("14rem");
    view.scroller.scrollTop += 40 * lineHeight;
    const shown: number = view.scroller.scrollTop;
    view.fixture.componentRef.setInput("leastRows", new Map<number, number>([[199, 40]]));
    view.fixture.detectChanges();
    await wrapped.settledAsync();

    expect(view.scroller.scrollTop).toBe(shown);
  });

  it("keeps the line at the top when wrapping goes off and the browser stops a fraction of a pixel before the last scroll position", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 201 }, (_, i) => `${i} ${WrapFixture.words}`).join("\n"));
    view.host.style.setProperty("--nol-code-editor-line-height", "18.25px");
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const above: number = [...view.editor.wrappedLines()].filter(([line]) => line < 150).reduce((sum, [, rows]) => sum + rows, 0);
    await view.scrollToAsync(above * 18.25);
    const before: string = wrapped.topText;
    await wrapped.wrapAsync(false);

    expect(above).toBeGreaterThan(300);
    expect([before, wrapped.topText].map(t => t.split(" ")[0])).toEqual(["150", "150"]);
  });

  it.each(KEPT_TOPS)("keeps $name when a host asks for it before it adds rows above, and tells where it is scrolled to then", async ({ topRow, leastRows, shownRow }) => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 200 }, (_, i) => `line ${i}`).join("\n"));
    const lineHeight: number = view.lineBox(0).height;
    await view.scrollToAsync(topRow * lineHeight);
    view.editor.keepTop();
    view.fixture.componentRef.setInput("leastRows", new Map<number, number>([[0, leastRows]]));
    await view.stableAsync();

    expect([view.editor.scrollPosition(), view.scroller.scrollTop].map(t => Math.round(t / lineHeight))).toEqual([shownRow, shownRow]);
  });

  it("breaks the lines in view at once around a closed fold, and none of the many it hides", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 12_000 }, (_, i) => `${i} ${WrapFixture.words}`).join("\n"));
    view.host.style.height = "60rem";
    view.fixture.componentRef.setInput("folds", new List<CodeFold>([new CodeFold(1, 11_998, true)]));
    await view.stableAsync();
    view.fixture.componentRef.setInput("wrap", true);
    // Nothing is awaited here, so the rest isn't broken in the background yet.
    view.fixture.detectChanges();
    const atOnce: number = view.editor.wrappedLines().size;
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    await DomWait.untilAsync("every line is broken", () => view.editor.wrappedLines().size === 12_000);

    expect(atOnce).toBeGreaterThan(1);
    expect(atOnce).toBeLessThan(2_000);
    expect([0, 11_999].map(t => wrapped.rowsOf(t).join(""))).toEqual([0, 11_999].map(t => `${t} ${WrapFixture.words}`));
  });

  it("keeps the text at the top when asked for the position it shows, and lets go of it when asked to, on an edit and on a scroll elsewhere, also in small steps", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 200 }, (_, i) => `${i} ${WrapFixture.words}`).join("\n"));
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const lineHeight: number = view.lineBox(0).height;
    await view.scrollToAsync(300 * lineHeight);
    const releases: readonly (() => void)[] = [() => view.editor.scrollTo(view.scroller.scrollTop), () => view.editor.releaseTop(),
      () => view.editor.document().apply(new List<TextEdit>([new TextEdit(TextRange.of(0, 0, 0, 0), "typed ")])), () => view.editor.scrollTo(view.scroller.scrollTop + 10 * lineHeight),
      () => Array.from({ length: 20 }, () => 2).forEach(t => view.editor.scrollTo(view.scroller.scrollTop + t))];
    const moved: number[] = [];
    for (const [index, release] of releases.entries()) {
      await wrapped.resizeAsync(index % 2 === 0 ? "14rem" : "18rem");
      release();
      const shown: number = view.scroller.scrollTop;
      view.fixture.componentRef.setInput("leastRows", new Map<number, number>([[0, 40 + index * 10]]));
      await wrapped.settledAsync();
      moved.push(Math.sign(Math.round(view.scroller.scrollTop - shown)));
    }

    expect(moved).toEqual([1, 0, 0, 0, 0]);
  });

  it("tells of no scroll while a blank row at the top has no place to keep, and of the next one", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(["short", ...Array.from({ length: 80 }, () => WrapFixture.words)].join("\n"));
    const lineHeight: number = view.lineBox(0).height;
    view.fixture.componentRef.setInput("leastRows", new Map<number, number>([[0, 40]]));
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    await view.scrollToAsync(10 * lineHeight);
    await wrapped.wrapAsync(false);
    const told: number[] = [];
    view.editor.scrollChange.subscribe(t => told.push(t));
    view.scroller.dispatchEvent(new Event("scroll"));
    const before: number = told.length;
    await view.scrollToAsync(20 * lineHeight);

    expect(wrapped.topText).toBe("");
    expect(before).toBe(0);
    expect(new Set(told)).toEqual(new Set([20 * lineHeight]));
  });
});
