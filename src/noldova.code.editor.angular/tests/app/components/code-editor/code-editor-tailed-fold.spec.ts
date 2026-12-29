/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";

import { TextEdit, TextPosition, TextRange, TextSelection } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { CodeBar } from "../../../../src/app/models/decorations/code-bar.ts";
import type { CodeBarAction } from "../../../../src/app/models/decorations/code-bar-action.ts";
import { CodeDecorations } from "../../../../src/app/models/decorations/code-decorations.ts";
import type { CodeGutterMarker } from "../../../../src/app/models/decorations/code-gutter-marker.ts";
import { CodeLineDecoration } from "../../../../src/app/models/decorations/code-line-decoration.ts";
import type { CodeRangeDecoration } from "../../../../src/app/models/decorations/code-range-decoration.ts";
import { CodeFold } from "../../../../src/app/models/folding/code-fold.ts";
import type { CodeInsertedRows } from "../../../../src/app/models/rows/code-inserted-rows.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { FoldOwner } from "../../../fixtures/fold-owner.fixture.ts";
import { KeywordTokenizer } from "../../../fixtures/keyword-tokenizer.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { RenderOptions } from "../../../fixtures/render-options.fixture.ts";
import { TinyTokenizer } from "../../../fixtures/tiny-tokenizer.fixture.ts";
import { WrapFixture } from "../../../fixtures/wrap.fixture.ts";

const MOD: string = navigator.platform.startsWith("Mac") ? "Meta" : "Control";
const MATCH: string = ".nol-code-editor-match";
const LINE: string = ".nol-code-editor-line";
const MARK: string = ".nol-code-editor-fold-mark";
const TAIL: string = ".nol-code-editor-fold-tail";
const SELECTION: string = ".nol-code-editor-selection";

describe("CodeEditorComponent's tailed folds", () => {
  const tailed = (startLine: number, lineCount: number, collapsed: boolean = true): CodeFold => new CodeFold(startLine, lineCount, collapsed, null, true, null, true);
  const boxOf = (view: EditorFixture, selector: string): DOMRect => view.one(selector).getBoundingClientRect();
  const numbersOf = (view: EditorFixture): readonly string[] => view.texts(".nol-code-editor-number");
  const selectAsync = async (view: EditorFixture, anchor: TextPosition, head: TextPosition): Promise<void> => {
    view.editor.select(new List<TextSelection>([new TextSelection(anchor, head)]));
    await view.stableAsync();
  };

  it("takes a closing line only for a headed fold", () => {
    expect([tailed(1, 2).tailed, tailed(0, 2).tailed, new CodeFold(1, 2, true, null, false, null, true).tailed, new CodeFold(1, 2, true, null, true).tailed])
      .toEqual([true, false, false, false]);
  });

  it.each([
    ["function f() {\n  return 1;\n}\nnext", "function f() {}", "}"],
    ["const a = [\n  1\n  ],\nnext", "const a = [],", "],"],
    ["call(\n  1\n\t);\nnext", "call();", ");"],
    ["/**\n * Text.\n */\nnext", "/***/", "*/"]
  ])("shows a closed block on one row, its closing line after the mark without its indent, and numbers on with the line after it: %j", async (text, row, tail) => {
    const view: EditorFixture = await EditorFixture.renderAsync(text);
    await FoldOwner.ofAsync(view.fixture, tailed(1, 2));

    expect([view.texts(LINE), view.texts(TAIL), numbersOf(view)]).toEqual([[row, "next"], [tail], ["1", "4"]]);
  });

  it("puts the mark and the closing line side by side on the heading line's row, each a quarter rem after the one before it, on one baseline", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("f() {\n  a\n  }\nnext");
    await FoldOwner.ofAsync(view.fixture, tailed(1, 2));
    const [line, mark, tail] = [view.lineBox(0), boxOf(view, MARK), boxOf(view, TAIL)];

    expect(PageStyle.rem(mark.left - view.columnLeft(0, 5))).toBeCloseTo(0.25, 2);
    expect(PageStyle.rem(tail.left - mark.right)).toBeCloseTo(0.25, 2);
    expect([PageStyle.rem(tail.top - line.top), PageStyle.rem(tail.height - line.height)]).toEqual([0, 0]);
    expect(PageStyle.rem(view.lineBox(1).top - line.bottom)).toBe(0);
    const heading: DOMRect | undefined = view.all(`${LINE} > span`)[0]?.getBoundingClientRect();
    const closing: DOMRect | undefined = view.all(`${TAIL} > span`)[0]?.getBoundingClientRect();
    expect([closing?.top, closing?.bottom]).toEqual([heading?.top, heading?.bottom]);
  });

  it("shows the closing line in its own colors, which stay on their letters without the indent", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("f\na\n  const }", new RenderOptions(new KeywordTokenizer()));
    await FoldOwner.ofAsync(view.fixture, tailed(1, 2));
    const kinds = (): readonly string[] => view.all(`${TAIL} > span`).map(t => t.className);
    await DomWait.untilAsync("the closing line has its colors", () => kinds().some(t => t !== "nol-code-editor-plain"));

    expect([view.texts(`${TAIL} > span`), kinds()]).toEqual([["const", " }"], ["nol-code-editor-token-keyword", "nol-code-editor-plain"]]);
  });

  it("shows the colors of a closing line far below the view's last line as the lines above it make them", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`/*\n${EditorFixture.lines(3000)}\nlet */`, new RenderOptions(new TinyTokenizer()));
    await FoldOwner.ofAsync(view.fixture, tailed(1, 3001));
    await DomWait.untilAsync("the closing line is part of the comment", () => view.all(`${TAIL} > .nol-code-editor-token-comment`).length === 1);

    expect([view.texts(LINE), view.texts(`${TAIL} > span`)]).toEqual([["/*let */"], ["let */"]]);
  });

  it("shows no closing line of an open fold, one with a blank last line, one that isn't tailed, or one the document ends in", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("a\nb\n}\nc\nd\n  \ne\nf\n}\ng\nh");
    await FoldOwner.ofAsync(view.fixture, tailed(1, 2, false), tailed(4, 2), new CodeFold(7, 2, true, null, true), tailed(10, 3));

    expect([view.all(TAIL).length, view.texts(LINE), view.all(MARK).length]).toEqual([0, ["a", "b", "}", "c", "e", "g"], 3]);
  });

  it("keeps a closing line that goes on with code on its own row, where the owner ends the fold before it", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("if (a) {\n  b\n} else {\n  c\n}\nd");
    await FoldOwner.ofAsync(view.fixture, tailed(1, 1, true), tailed(3, 2));

    expect(view.texts(LINE)).toEqual(["if (a) {b", "} else {}", "d"]);
    await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 1, true, null, true), tailed(3, 2));
    expect(view.texts(LINE)).toEqual(["if (a) {", "} else {}", "d"]);
  });

  it("follows an edit of its closing line", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("a(\nb\n);\nc");
    await FoldOwner.ofAsync(view.fixture, tailed(1, 2));
    view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(2, 0, 2, 2), "], x);")]));
    await view.stableAsync();

    expect(view.texts(TAIL)).toEqual(["], x);"]);
  });

  it("opens at a press on the mark, and puts the caret at the heading line's end at one on the closing line, where typing goes", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("f() {\n  a\n}\nnext");
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, tailed(1, 2));
    const box: DOMRect = boxOf(view, TAIL);
    const point: MouseEventInit = { clientX: box.right - 1, clientY: box.top + box.height / 2, bubbles: true, cancelable: true, button: 0 };
    view.one(TAIL).dispatchEvent(new MouseEvent("mousedown", point));
    document.dispatchEvent(new MouseEvent("mouseup", point));
    await view.stableAsync();
    const { line, column } = view.editor.caret();
    const caret: DOMRect = boxOf(view, ".nol-code-editor-caret");

    expect([line, column, owner.asked, Math.round(caret.left - view.columnLeft(0, 5))]).toEqual([0, 5, [], 0]);
    await userEvent.keyboard("{ArrowRight}");
    expect(view.editor.caret()).toEqual(new TextPosition(3, 0));
    view.one(MARK).dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    await view.stableAsync();
    expect([owner.asked, view.texts(LINE), view.all(TAIL).length]).toEqual([[1], ["f() {", "  a", "}", "next"], 0]);
  });

  it("closes and opens with the fold keys", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("f() {\n  a\n}\nnext");
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, tailed(1, 2, false));
    view.editor.focus();
    await selectAsync(view, new TextPosition(2, 1), new TextPosition(2, 1));
    owner.press("BracketLeft");
    await view.stableAsync();
    const closed: readonly unknown[] = [view.texts(LINE), view.editor.caret()];
    owner.press("BracketRight");
    await view.stableAsync();

    expect(closed).toEqual([["f() {}", "next"], new TextPosition(0, 5)]);
    expect(view.texts(LINE)).toEqual(["f() {", "  a", "}", "next"]);
  });

  it("marks the closing line selected with the lines around it, and copies every line", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("f() {\n  a\n  }\nnext");
    await FoldOwner.ofAsync(view.fixture, tailed(1, 2));
    const shapes = (): readonly number[] => view.all(SELECTION).map(t => PageStyle.rem(t.getBoundingClientRect().right - boxOf(view, TAIL).right));
    const space: number = PageStyle.rem(view.columnLeft(0, 1) - view.columnLeft(0, 0));
    await selectAsync(view, new TextPosition(0, 2), new TextPosition(3, 2));
    const around: number = shapes()[0] ?? Number.NaN;
    const left: number = PageStyle.rem(boxOf(view, SELECTION).left - view.columnLeft(0, 2));
    const data: DataTransfer = new DataTransfer();
    view.input.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
    await selectAsync(view, new TextPosition(0, 2), new TextPosition(2, 3));
    const toEnd: readonly number[] = shapes();
    await selectAsync(view, new TextPosition(0, 0), new TextPosition(0, 5));
    const heading: number = PageStyle.rem(boxOf(view, SELECTION).right - view.columnLeft(0, 5));

    expect(data.getData("text/plain")).toBe(") {\n  a\n  }\nne");
    expect(left).toBeCloseTo(0, 2);
    expect(heading).toBeCloseTo(0, 2);
    expect(around).toBeCloseTo(space, 2);
    expect(toEnd.length).toBe(1);
    expect(toEnd[0]).toBeCloseTo(0, 2);
  });

  it("scrolls sideways to the closing line's end after a very long heading line, which wraps nothing", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`${"x".repeat(200)} {\n  a\n}\nnext`);
    await FoldOwner.ofAsync(view.fixture, tailed(1, 2));
    await EditorFixture.nextFrameAsync();
    view.scroller.scrollLeft = view.scroller.scrollWidth;
    await view.stableAsync();
    const right: number = view.scroller.getBoundingClientRect().left + view.scroller.clientWidth;

    expect(boxOf(view, TAIL).right).toBeLessThanOrEqual(right + 0.5);
    expect(boxOf(view, TAIL).left).toBeGreaterThan(view.scroller.getBoundingClientRect().left);
  });

  it.each([true, false])("keeps the mark and the whole closing line in a wrapped view at every length of the heading line, on a row below where they don't fit, text only %s", async isTextOnly => {
    const lengths: readonly number[] = Array.from({ length: 60 }, (_, i) => i + 10);
    const view: EditorFixture = await EditorFixture.renderAsync(lengths.map(t => `${"x".repeat(t)}\nhidden\n  }, true);`).join("\n"));
    view.host.style.height = "300rem";
    view.host.style.setProperty("--nol-code-editor-inset", "0");
    view.fixture.componentRef.setInput("textOnly", isTextOnly);
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, ...lengths.map((_, i) => tailed(i * 3 + 1, 2)));
    await wrapped.settledAsync();
    await DomWait.untilAsync("every closing line is drawn", () => view.all(TAIL).length === lengths.length);
    const lowered: readonly HTMLElement[] = wrapped.rows.filter(t => t.textContent === "}, true);");
    const fullest: number = Math.max(...wrapped.rows.map(t => t.textContent.length));

    expect([wrapped.overflows(), wrapped.unevenRows(), view.all(MARK).length]).toEqual([[], [], lengths.length]);
    expect(view.all(TAIL).filter(t => t.scrollWidth > t.clientWidth).length).toBe(0);
    expect(view.all(TAIL).every(t => t.previousElementSibling?.matches(MARK) === true)).toBe(true);
    expect(lowered.length).toBeGreaterThan(0);
    expect(lowered.length).toBeLessThan(lengths.length);
    expect(wrapped.rows.filter(t => t.querySelector(TAIL) !== null && !lowered.includes(t)).every(t => t.textContent.length <= fullest)).toBe(true);
    lowered[0]?.querySelector(MARK)?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    expect(owner.asked.length).toBe(1);
  });

  it("gives the row below a wrapped heading line its tints and no number, passes it with the arrow keys, and puts a press there at the heading line's end", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("ab\nhidden\n}\nnext");
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    await FoldOwner.ofAsync(view.fixture, tailed(1, 2));
    await wrapped.settledAsync();
    const fits: number = wrapped.rows.length;
    view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(2, 0, 2, 1), `}${"é".repeat(100)}`)]));
    view.fixture.componentRef.setInput("decorations", new List<CodeDecorations>([new CodeDecorations(new List<CodeLineDecoration>([new CodeLineDecoration(0, 1, "rgb(1, 2, 3)")]))]));
    await wrapped.settledAsync();

    expect([fits, wrapped.texts.map(t => t.slice(0, 3)), numbersOf(view), wrapped.overflows()]).toEqual([2, ["ab", "}éé", "nex"], ["1", "", "4"], []]);
    expect(view.all(".nol-code-editor-row").map(t => t.querySelectorAll(".nol-code-editor-paint").length)).toEqual([1, 1, 0]);
    expect([view.all(`${LINE}:first-child ${MARK}`).length, view.one(TAIL).scrollWidth > view.one(TAIL).clientWidth]).toEqual([0, true]);
    expect(wrapped.press(1, view.lineBox(1).left + 60)).toEqual(new TextPosition(0, 2));
    await userEvent.keyboard("{ArrowDown}");
    expect(view.editor.caret().line).toBe(3);
    await userEvent.keyboard("{ArrowUp}");
    expect(view.editor.caret().line).toBe(0);
    await selectAsync(view, new TextPosition(0, 0), new TextPosition(3, 1));
    const shapes: readonly DOMRect[] = view.all(SELECTION).map(t => t.getBoundingClientRect());
    expect(shapes.map(t => Math.round((t.top - view.lineBox(0).top) / view.lineBox(0).height))).toEqual([0, 1, 2]);
    expect(shapes[1]?.right).toBeGreaterThanOrEqual(boxOf(view, TAIL).right);
    await selectAsync(view, new TextPosition(0, 0), new TextPosition(0, 2));
    expect(view.all(SELECTION).length).toBe(1);
  });

  it("shows no row for a fold whose heading line an earlier fold hides", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`a\nb\nc\nd\n${"y".repeat(100)}\ne`);
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 2, true, null, true), tailed(3, 2));
    await wrapped.settledAsync();

    expect(wrapped.texts).toEqual(["a", "e"]);
  });

  it.each([1, 3])("draws the row below once, right under a heading line of %i rows and before a bar inserted there", async rows => {
    const view: EditorFixture = await EditorFixture.renderAsync(`ab\nhidden\n}${"é".repeat(100)}\nnext`);
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    await FoldOwner.ofAsync(view.fixture, tailed(1, 2));
    view.fixture.componentRef.setInput("leastRows", new Map<number, number>([[0, rows]]));
    view.fixture.componentRef.setInput("decorations", new List<CodeDecorations>([new CodeDecorations(new List<CodeLineDecoration>(), new List<CodeRangeDecoration>(),
      new List<CodeGutterMarker>(), new List<CodeInsertedRows>([new CodeBar("bar", 1, "note", null, new List<CodeBarAction>())]))]));
    await wrapped.settledAsync();
    const rowOf = (selector: string): readonly number[] => view.all(selector).map(t => Math.floor((t.getBoundingClientRect().top - view.lineBox(0).top) / view.lineBox(0).height + 0.5));

    expect([rowOf(MARK), rowOf(TAIL), rowOf(".nol-code-editor-bar")]).toEqual([[rows], [rows], [rows + 1]]);
    expect(wrapped.texts.at(-1)).toBe("next");
    expect(view.editor.wrappedLines().has(0)).toBe(false);
  });

  it("keeps the row below at the top of the view when the width changes", async () => {
    const line = (index: number): string => `${100 + index} ${WrapFixture.words}`;
    const view: EditorFixture = await EditorFixture.renderAsync([line(0), line(1), "hidden", `}${"é".repeat(100)}`, ...Array.from({ length: 60 }, (_, i) => line(i))].join("\n"));
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    await FoldOwner.ofAsync(view.fixture, tailed(2, 2));
    await wrapped.settledAsync();
    await view.scrollToAsync(boxOf(view, TAIL).top - view.scroller.getBoundingClientRect().top);
    const tops: string[] = [wrapped.topText.slice(0, 2)];
    for (const width of ["14rem", "30rem"]) {
      await wrapped.resizeAsync(width);
      tops.push(wrapped.topText.slice(0, 2));
    }

    expect(tops).toEqual(["}é", "}é", "}é"]);
  });

  it.each([[false, 0], [true, 1]])("marks the mark and the closing line selected with the hidden lines alone, in either direction, in a wrapped view: %s", async (isWrapped, row) => {
    const view: EditorFixture = await EditorFixture.renderAsync(`ab\n  a\n  }${isWrapped ? "é".repeat(100) : ""}\nnext`);
    view.fixture.componentRef.setInput("wrap", isWrapped);
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, tailed(1, 2, false));
    const [start, end]: readonly [TextPosition, TextPosition] = [new TextPosition(1, 0), new TextPosition(3, 1)];
    for (const [anchor, head] of [[start, end], [end, start]] as const) {
      await selectAsync(view, anchor, head);
      owner.turn(1);
      await view.stableAsync();
      const closed: readonly number[] = owner.closed;
      const [shape, next, ...others]: readonly DOMRect[] = view.all(SELECTION).map(t => t.getBoundingClientRect());

      expect([closed, others.length, Math.round(((shape?.top ?? 0) - view.lineBox(0).top) / view.lineBox(0).height), (next?.top ?? 0) > (shape?.top ?? 0)]).toEqual([[1], 0, row, true]);
      expect(PageStyle.rem((shape?.left ?? 0) - view.columnLeft(0, 0))).toBeCloseTo(isWrapped ? 0 : PageStyle.rem(view.columnLeft(0, 2) - view.columnLeft(0, 0)), 2);
      expect(shape?.right).toBeGreaterThan(boxOf(view, TAIL).right);
      owner.turn(1);
      await view.stableAsync();
    }
  });

  it.each([
    ["after its indent", 3, 4, 5, ["0-1", "3-4"]],
    ["the whole indent", 4, 6, 1, []],
    ["across its indent's end", 4, 7, 2, ["0-1"]],
    ["one space, in its indent and its text", 4, 5, 5, ["2-3"]]
  ])("marks the matches a find has in the closing line as it is shown: %s", async (_, start, end, count, columns) => {
    const view: EditorFixture = await EditorFixture.renderAsync("ab }  }{\n  a\n  }, }\nnext }");
    await FoldOwner.ofAsync(view.fixture, tailed(1, 2));
    await selectAsync(view, new TextPosition(0, start), new TextPosition(0, end));
    view.editor.focus();
    await userEvent.keyboard(`{${MOD}>}f{/${MOD}}`);
    await DomWait.untilAsync("the matches are marked", () => view.all(MATCH).length > 0);
    const closing: DOMRect = boxOf(view, TAIL);
    const boxes: readonly DOMRect[] = view.all(MATCH).map(t => t.getBoundingClientRect());
    const width: number = view.columnLeft(0, 1) - view.columnLeft(0, 0);
    const columnAt = (x: number): number => Math.round((x - closing.left) / width * 10) / 10;
    const inClosing: readonly DOMRect[] = boxes.filter(t => t.left >= closing.left - 1 && t.top < closing.bottom - 1);

    expect(boxes.length).toBe(count);
    expect(inClosing.map(t => `${columnAt(t.left)}-${columnAt(t.right)}`)).toEqual(columns);
  });

  it("marks no match in the part of a closing line that a wrapped view cuts off", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`-\nhidden\n}${"-".repeat(100)}\nnext`);
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    await FoldOwner.ofAsync(view.fixture, tailed(1, 2));
    await wrapped.settledAsync();
    await selectAsync(view, new TextPosition(0, 0), new TextPosition(0, 1));
    view.editor.focus();
    await userEvent.keyboard(`{${MOD}>}f{/${MOD}}`);
    await DomWait.untilAsync("the matches are marked", () => view.all(MATCH).length > 1);
    const boxes: readonly DOMRect[] = view.all(MATCH).map(t => t.getBoundingClientRect());

    expect(boxes.length).toBeLessThan(100);
    expect(boxes.filter(t => t.width < 1).length).toBe(0);
    expect(Math.max(...boxes.map(t => t.right))).toBeLessThanOrEqual(boxOf(view, TAIL).right + 0.5);
  });
});
