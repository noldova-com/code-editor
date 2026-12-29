/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TextEdit, TextPosition, TextRange, TextSelection } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import type { CodePlace } from "../../../../src/app/models/rows/code-place.ts";
import { CodeFold } from "../../../../src/app/models/folding/code-fold.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { FoldOwner } from "../../../fixtures/fold-owner.fixture.ts";
import { SearchFixture } from "../../../fixtures/search.fixture.ts";
import { WrapFixture } from "../../../fixtures/wrap.fixture.ts";

describe("CodeEditorComponent's caret around headed folds", () => {
  const caretAt = (view: EditorFixture): string => `${view.editor.caret().line}:${view.editor.caret().column}`;
  const selectAsync = async (view: EditorFixture, anchor: TextPosition, head: TextPosition = anchor): Promise<void> => {
    view.editor.select(new List<TextSelection>([new TextSelection(anchor, head)]));
    await view.stableAsync();
  };
  const pressAsync = async (view: EditorFixture, keys: string): Promise<string> => {
    await userEvent.keyboard(keys);
    await view.stableAsync();

    return caretAt(view);
  };
  const drawnAt = (view: EditorFixture): readonly number[] => {
    const box: DOMRect = view.one(".nol-code-editor-caret").getBoundingClientRect();
    const first: DOMRect = view.lineBox(0);

    return [Math.round((box.top - first.top) / first.height), Math.round(box.left)];
  };
  const isInView = (view: EditorFixture | SearchFixture): boolean => {
    const caret: DOMRect | undefined = view.all(".nol-code-editor-caret")[0]?.getBoundingClientRect();
    const box: DOMRect = view.one(".nol-code-editor-scroller").getBoundingClientRect();

    return !Object.isUndefined(caret) && caret.top >= box.top - 0.5 && caret.bottom <= box.bottom + 0.5;
  };

  it("stands at the end of the heading line once the fold key closes the fold over it, where typing goes, and the unfold key opens the fold again", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(8));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 3, false, null, true));
    view.editor.focus();
    await selectAsync(view, new TextPosition(2, 1));

    owner.press("BracketLeft");
    await view.stableAsync();
    const closed: readonly unknown[] = [owner.closed, caretAt(view), view.carets(), drawnAt(view)];
    await userEvent.keyboard("x");
    await view.stableAsync();
    const typed: readonly string[] = [view.document.lineText(0), view.document.lineText(2)];
    owner.press("BracketRight");
    await view.stableAsync();

    expect(closed).toEqual([[1], "0:6", ["0:6>0:6"], [0, Math.round(view.columnLeft(0, 6))]]);
    expect([typed, owner.closed, owner.asked, caretAt(view)]).toEqual([["line 0x", "line 2"], [], [1, 1], "0:7"]);
  });

  it.each<[string, readonly [number, number], readonly [number, number], string, string, string]>([
    ["around the fold", [0, 2], [5, 2], "0:2>5:2", "ne 0\nline 1\nline 2\nline 3\nline 4\nli", "lixne 5\nline 6\nline 7"],
    ["of the hidden lines and more", [1, 0], [5, 2], "1:0>5:2", "line 1\nline 2\nline 3\nline 4\nli", "line 0\nxne 5\nline 6\nline 7"],
    ["to the hidden lines' end", [0, 2], [3, 6], "0:2>3:6", "ne 0\nline 1\nline 2\nline 3", "lix\nline 4\nline 5\nline 6\nline 7"],
    ["that begins in it", [2, 2], [5, 2], "4:0>5:2", "line 4\nli", "line 0\nline 1\nline 2\nline 3\nxne 5\nline 6\nline 7"],
    ["that ends in it", [0, 2], [2, 2], "0:2>0:6", "ne 0", "lix\nline 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7"],
    ["of just the hidden lines", [1, 0], [3, 6], "0:6>0:6", "", "line 0x\nline 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7"],
    ["within it", [1, 2], [3, 2], "0:6>0:6", "", "line 0x\nline 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7"]
  ])("keeps of a selection %s what stays in view as the fold closes, in both directions, and replaces only that", async (_, start, end, kept, copied, typed) => {
    const results: (readonly unknown[])[] = [];
    for (const [anchor, head] of [[start, end], [end, start]] as const) {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(8));
      const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 3, false, null, true));
      view.editor.focus();
      await selectAsync(view, new TextPosition(...anchor), new TextPosition(...head));
      view.one(".nol-code-editor-fold-icon").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      await view.stableAsync();
      const shown: string = view.carets().join();
      const asked: readonly number[] = [...owner.asked];
      const data: DataTransfer = new DataTransfer();
      view.input.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
      await userEvent.keyboard("x");
      await view.stableAsync();
      results.push([shown, data.getData("text/plain"), view.document.text(), asked]);
    }

    expect(results).toEqual([[kept, copied, typed, [1]], [kept.split(">").reverse().join(">"), copied, typed, [1]]]);
  });

  it("keeps everything selected as a fold to the document's end closes, and shortens only at the second of two folds", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(8));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 2, false, null, true), new CodeFold(5, 3, false, null, true));
    await selectAsync(view, new TextPosition(0, 0), new TextPosition(7, 6));
    owner.turn(5);
    await view.stableAsync();
    const all: readonly string[] = view.carets();
    owner.turn(5);
    await selectAsync(view, new TextPosition(1, 0), new TextPosition(6, 2));
    owner.turn(1);
    await view.stableAsync();
    const first: readonly string[] = view.carets();
    owner.turn(5);
    await view.stableAsync();

    expect([all, first, view.carets(), owner.asked]).toEqual([["0:0>7:6"], ["1:0>6:2"], ["1:0>4:6"], []]);
  });

  it.each<[string, readonly [number, number], readonly [number, number], string, string, string]>([
    ["within the outer one", [2, 0], [4, 2], "0:6>0:6", "", "line 0x\nline 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7"],
    ["that goes on past the outer one", [2, 0], [7, 2], "6:0>7:2", "line 6\nli", "line 0\nline 1\nline 2\nline 3\nline 4\nline 5\nxne 7"],
    ["that begins before the outer one", [0, 2], [3, 6], "0:2>0:6", "ne 0", "lix\nline 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7"]
  ])("keeps a selection %s that holds an inner fold as that one closes, and only its part in view as the outer one closes after it", async (_, start, end, kept, copied, typed) => {
    const results: (readonly unknown[])[] = [];
    for (const [anchor, head] of [[start, end], [end, start]] as const) {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(8));
      const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 5, false, null, true), new CodeFold(2, 2, false, null, true));
      view.editor.focus();
      await selectAsync(view, new TextPosition(...anchor), new TextPosition(...head));
      const before: string = view.carets().join();
      owner.turn(2);
      await view.stableAsync();
      const inner: string = view.carets().join();
      owner.turn(1);
      await view.stableAsync();
      const outer: string = view.carets().join();
      const asked: readonly number[] = [...owner.asked];
      const data: DataTransfer = new DataTransfer();
      view.input.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
      await userEvent.keyboard("x");
      await view.stableAsync();
      results.push([inner === before, outer, data.getData("text/plain"), view.document.text(), asked]);
    }

    expect(results).toEqual([[true, kept, copied, typed, []], [true, kept.split(">").reverse().join(">"), copied, typed, []]]);
  });

  it("shortens a selection that holds an inner fold as the outer one closes, also when another caret comes at the same time", async () => {
    const results: (readonly unknown[])[] = [];
    const start: TextPosition = new TextPosition(2, 0);
    const end: TextPosition = new TextPosition(4, 2);
    for (const [anchor, head] of [[start, end], [end, start]] as const) {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(8));
      const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 5, false, null, true), new CodeFold(2, 2, false, null, true));
      await selectAsync(view, anchor, head);
      owner.turn(2);
      await view.stableAsync();
      view.editor.select(new List<TextSelection>([new TextSelection(anchor, head), new TextSelection(new TextPosition(7, 0))]));
      owner.turn(1);
      await view.stableAsync();
      results.push([view.carets(), owner.asked, owner.closed]);
    }

    expect(results).toEqual([[["0:6>0:6", "7:0>7:0"], [], [1, 2]], [["0:6>0:6", "7:0>7:0"], [], [1, 2]]]);
  });

  it("asks the owner for an outer fold too that closes over a place still waiting for an inner one", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(8));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 5, false, null, true), new CodeFold(2, 2, true, null, true));
    owner.waits = true;
    await selectAsync(view, new TextPosition(2, 1));
    owner.turn(1);
    await view.stableAsync();
    const asked: readonly number[] = [...owner.asked];
    owner.turn(2);
    owner.turn(1);
    await view.stableAsync();

    expect([asked, owner.asked, caretAt(view), isInView(view)]).toEqual([[2, 1], [2, 1], "2:1", true]);
  });

  it.each([false, true])("comes into view once a long fold has opened over it or closed on it, for a selection, an edit from below and the fold keys, wrapped %s", async isWrapped => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(600));
    view.fixture.componentRef.setInput("wrap", isWrapped);
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 200, true, null, true));
    view.editor.focus();
    const shown: (readonly unknown[])[] = [];
    const add = (): void => void shown.push([caretAt(view), owner.closed, isInView(view)]);

    await selectAsync(view, new TextPosition(150, 2));
    add();
    owner.press("BracketLeft");
    await view.stableAsync();
    add();
    await selectAsync(view, new TextPosition(201, 0));
    await userEvent.keyboard("{Backspace}");
    await view.stableAsync();
    add();
    await view.scrollToAsync(0);
    owner.press("BracketLeft");
    await view.stableAsync();
    add();
    await view.scrollToAsync(view.lineBox(0).height * 300);
    owner.press("BracketRight");
    await view.stableAsync();
    add();

    expect(shown).toEqual([["150:2", [], true], ["0:6", [1], true], ["200:8", [], true], ["0:6", [1], true], ["0:6", [], true]]);
  });

  it("brings a match it finds in a long closed fold into view", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync(EditorFixture.lines(600));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 200, true, null, true));
    const control: string = navigator.platform.startsWith("Mac") ? "Meta" : "Control";
    await userEvent.keyboard(`{${control}>}f{/${control}}`);
    await DomWait.untilAsync("the find bar opens", () => !Object.isNull(view.bar));
    await userEvent.fill(view.field("Find"), "line 150");
    await DomWait.untilAsync("the match is found", () => view.selected === "150:0>150:8");
    await view.stableAsync();

    expect([owner.closed, isInView(view)]).toEqual([[], true]);
  });

  it.each<[string, (view: EditorFixture, place: CodePlace | null) => Promise<void>, string]>([
    ["nothing", (): Promise<void> => Promise.resolve(), "150:0"],
    ["another selection", (view): Promise<void> => selectAsync(view, new TextPosition(0, 1)), "0:1"],
    ["a saved place", (view, place): Promise<void> => {
      view.editor.showPlace(place);

      return view.stableAsync();
    }, "line 400"],
    ["the owner's scroll", (view): Promise<void> => {
      view.editor.scrollTo(view.lineBox(0).height * 201);

      return view.stableAsync();
    }, "scrolled"],
    ["the person's scroll", (view): Promise<void> => view.scrollToAsync(view.lineBox(0).height * 201), "scrolled"],
    ["the scroll keys", async (view): Promise<void> => {
      const isMac: boolean = navigator.platform.startsWith("Mac");
      await userEvent.keyboard(isMac ? "{Meta>}{PageDown}{/Meta}" : "{Alt>}{PageDown}{/Alt}");
      await view.stableAsync();
    }, "scrolled"]
  ])("comes into view when the owner opens the fold later, unless the view moved on by %s", async (_, moveAsync, shown) => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(600));
    await view.scrollToAsync(view.lineBox(0).height * 400);
    const place: CodePlace | null = view.editor.place();
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 200, true, null, true));
    owner.waits = true;
    view.editor.focus();
    await selectAsync(view, new TextPosition(150, 0));
    await moveAsync(view, place);
    const top: number = view.scroller.scrollTop;
    owner.turn(1);
    await view.stableAsync();

    expect(owner.asked).toEqual([1]);
    if (shown === "scrolled")
      expect([top > 0, view.scroller.scrollTop, isInView(view)]).toEqual([true, top, false]);
    else if (shown === "line 400")
      expect(isInView(view)).toBe(false);
    else
      expect([caretAt(view), isInView(view)]).toEqual([shown, true]);
  });

  it("goes past the hidden lines with Left and Right, by a word too, and no further than the heading line where they end the document", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(8));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 3, true, null, true), new CodeFold(6, 2, true, null, true));
    view.editor.focus();
    await selectAsync(view, new TextPosition(0, 6));
    const word: string = navigator.platform.startsWith("Mac") ? "Alt" : "Control";

    const places: readonly string[] = [
      await pressAsync(view, "{ArrowRight}"), await pressAsync(view, "{ArrowLeft}"), await pressAsync(view, `{${word}>}{ArrowRight}{/${word}}`),
      await pressAsync(view, `{${word}>}{ArrowLeft}{/${word}}`), await pressAsync(view, "{Shift>}{ArrowRight}{/Shift}")
    ];
    const extended: readonly string[] = view.carets();
    await selectAsync(view, new TextPosition(5, 6));
    const last: string = await pressAsync(view, "{ArrowRight}");

    expect([places, extended, last, owner.asked]).toEqual([["4:0", "0:6", "4:0", "0:6", "4:0"], ["0:6>4:0"], "5:6", []]);
  });

  it("opens every fold around a place it comes to by an edit, and types there", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(8));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 3, true, null, true), new CodeFold(2, 2, true, null, true), new CodeFold(6, 1, true, null, true));
    view.editor.focus();
    await selectAsync(view, new TextPosition(4, 0));

    await userEvent.keyboard("{Backspace}");
    await view.stableAsync();
    const opened: readonly unknown[] = [owner.closed, owner.asked, caretAt(view)];
    await userEvent.keyboard("x");
    await view.stableAsync();

    expect([opened, view.document.lineText(3)]).toEqual([[[6], [1, 2], "3:6"], "line 3xline 4"]);
  });

  it.each<[string, (view: EditorFixture) => Promise<void>, string, readonly number[]]>([
    ["an edit from below", async (view): Promise<void> => {
      await selectAsync(view, new TextPosition(4, 0));
      await userEvent.keyboard("{Backspace}");
      await view.stableAsync();
    }, "3:6>3:6", [1]],
    ["a selection that ends in it", (view): Promise<void> => selectAsync(view, new TextPosition(0, 2), new TextPosition(2, 2)), "0:2>2:2", [1]],
    ["a selection outside it", (view): Promise<void> => selectAsync(view, new TextPosition(5, 1), new TextPosition(4, 2)), "5:1>4:2", []]
  ])("opens the fold only where it hides the place, though its owner gives new folds with each change, for %s", async (_, moveAsync, selected, asked) => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(8));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 3, true, null, true));
    owner.renews();
    view.editor.focus();
    await moveAsync(view);

    expect([view.carets().join(), owner.asked]).toEqual([selected, asked]);
  });

  it("opens the fold around a match it finds, which stays selected", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync(EditorFixture.lines(8));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 3, true, null, true));
    const control: string = navigator.platform.startsWith("Mac") ? "Meta" : "Control";
    await userEvent.keyboard(`{${control}>}f{/${control}}`);
    await DomWait.untilAsync("the find bar opens", () => !Object.isNull(view.bar));
    await userEvent.fill(view.field("Find"), "line 2");
    await DomWait.untilAsync("the match is found", () => view.selected === "2:0>2:6");
    await view.stableAsync();

    expect([owner.closed, owner.asked, view.selected]).toEqual([[], [1], "2:0>2:6"]);
  });

  it("is drawn at the heading line's end for a selection of everything whose end is hidden, which opens nothing and copies it all", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`${"wide ".repeat(30)}\n${"hidden ".repeat(40)}`);
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 1, true, null, true));
    await wrapped.settledAsync();
    view.editor.focus();
    await selectAsync(view, new TextPosition(0, 0), new TextPosition(1, 280));
    const data: DataTransfer = new DataTransfer();
    view.input.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));

    expect(view.all(".nol-code-editor-line").length).toBeGreaterThan(1);
    expect([drawnAt(view)[0], owner.asked, data.getData("text/plain").length]).toEqual([view.all(".nol-code-editor-line").length - 1, [], 431]);
  });

  it("shows a saved place of a hidden wrapped line at the line that heads the fold, and keeps that line at the top as the fold closes", async () => {
    const lines: string[] = EditorFixture.lines(60).split("\n");
    lines[21] = "hidden ".repeat(40);
    const first: EditorFixture = await EditorFixture.renderAsync(lines.join("\n"));
    const kept: WrapFixture = await WrapFixture.ofAsync(first);
    await first.scrollToAsync(24 * first.lineBox(0).height);
    await kept.settledAsync();
    const saved: CodePlace | null = first.editor.place();
    first.editor.keepTop();
    await FoldOwner.ofAsync(first.fixture, new CodeFold(21, 1, true, null, true));
    await kept.settledAsync();
    const keptTop: string = kept.topText;
    const second: EditorFixture = await EditorFixture.renderAsync(lines.join("\n"));
    const shown: WrapFixture = await WrapFixture.ofAsync(second);
    await FoldOwner.ofAsync(second.fixture, new CodeFold(21, 1, true, null, true));
    second.editor.showPlace(saved);
    await shown.settledAsync();

    expect([saved?.line, keptTop, shown.topText]).toEqual([21, "line 20", "line 20"]);
  });

  it("shows no toggle and no mark of a fold that starts past the last line, until the document has that line", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("a\nb\nc");
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(3, 2, true, null, true));
    const shown = (): readonly number[] => [view.all(".nol-code-editor-fold-icon").length, view.all(".nol-code-editor-fold-mark").length];
    view.editor.focus();
    await selectAsync(view, new TextPosition(2, 0));
    const without: readonly number[] = shown();
    owner.press("BracketRight");
    await selectAsync(view, new TextPosition(1, 1));
    await userEvent.keyboard("{Enter}");
    await view.stableAsync();
    const grown: readonly number[] = shown();
    await userEvent.keyboard("{Backspace}");
    await view.stableAsync();

    expect([without, owner.asked, grown, shown()]).toEqual([[0, 0], [], [1, 1], [0, 0]]);
  });

  it("stays where an action put it, and comes into view, when another fold closes and the lines wrap before the owner answers", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(600));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 200, true, null, true), new CodeFold(300, 10, false, null, true));
    owner.waits = true;
    view.editor.focus();
    await selectAsync(view, new TextPosition(150, 0));
    owner.turn(300);
    await view.stableAsync();
    const waiting: string = caretAt(view);
    owner.turn(1);
    await view.stableAsync();
    const opened: readonly unknown[] = [caretAt(view), isInView(view)];
    owner.press("BracketLeft");
    await WrapFixture.ofAsync(view);
    owner.turn(300);
    await view.stableAsync();
    const asking: string = caretAt(view);
    owner.turn(1);
    await view.stableAsync();

    expect([waiting, opened, asking, caretAt(view), isInView(view), owner.asked]).toEqual(["150:0", ["150:0", true], "150:0", "0:6", true, [1, 1]]);
  });

  it.each<[string, (view: EditorFixture, left: number) => Promise<void>, boolean]>([
    ["only the view's own reveal came between", (view): Promise<void> => view.scrollToAsync(view.scroller.scrollTop), true],
    ["the owner gave the view the same place again", (view): Promise<void> => {
      view.editor.scrollSidewaysTo(view.scroller.scrollLeft);
      view.editor.scrollTo(view.scroller.scrollTop);

      return view.stableAsync();
    }, true],
    ["the person scrolled sideways", (view, left): Promise<void> => {
      view.scroller.scrollLeft = left;

      return view.scrollToAsync(view.scroller.scrollTop);
    }, false],
    ["the owner scrolled sideways", (view, left): Promise<void> => {
      view.editor.scrollSidewaysTo(left);

      return view.stableAsync();
    }, false]
  ])("comes into view sideways too as the owner opens the fold later when %s", async (_, moveAsync, isShown) => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 600 }, (_line, i) => `line ${i} ${"wide ".repeat(60)}`).join("\n"));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 200, true, null, true));
    owner.waits = true;
    view.editor.focus();
    await selectAsync(view, new TextPosition(150, 0));
    const left: number = view.scroller.scrollLeft;
    await moveAsync(view, left / 2);
    const moved: number = view.scroller.scrollLeft;
    owner.turn(1);
    await view.stableAsync();

    expect([left > 100, owner.asked]).toEqual([true, [1]]);
    expect([isInView(view), view.scroller.scrollLeft]).toEqual(isShown ? [true, 0] : [false, moved]);
  });

  it.each([false, true])("leaves the view where the person scrolled it back to while a fold key waits, though an earlier caret was shown there, all of it before a scroll event comes: %s", async isAtOnce => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 600 }, (_, i) => `line ${i} ${"wide ".repeat(60)}`).join("\n"));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 200, false, null, true));
    owner.waits = true;
    view.editor.focus();
    await selectAsync(view, new TextPosition(150, 0));
    view.editor.scrollSidewaysTo(300);
    if (!isAtOnce)
      await view.stableAsync();
    const moved: number = view.scroller.scrollLeft;
    owner.press("BracketLeft");
    if (!isAtOnce)
      await view.stableAsync();
    view.scroller.scrollLeft = 0;
    await view.scrollToAsync(view.scroller.scrollTop);
    owner.turn(1);
    await view.stableAsync();

    expect([moved, owner.asked, owner.closed, view.scroller.scrollLeft]).toEqual([300, [1], [1], 0]);
  });

  it("leaves the view where the person scrolled it while a fold key waits, though an earlier caret was to be shown there", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 600 }, (_, i) => `line ${i} ${"wide ".repeat(60)}`).join("\n"));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 200, false, null, true));
    owner.waits = true;
    view.editor.focus();
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(150, 200))]));
    const shown: number = view.scroller.scrollLeft;
    view.scroller.scrollLeft = 0;
    await view.scrollToAsync(view.scroller.scrollTop);
    owner.press("BracketLeft");
    await view.stableAsync();
    view.scroller.scrollLeft = shown;
    await view.scrollToAsync(view.scroller.scrollTop);
    owner.turn(1);
    await view.stableAsync();

    expect([shown > 100, owner.asked, owner.closed, view.scroller.scrollLeft]).toEqual([true, [1], [1], shown]);
  });

  it("wraps its lines as without folds beside a headed fold of no lines or past the last line, and keeps room for a mark once the fold has a line", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`${"x".repeat(300)}\nb`);
    view.fixture.componentRef.setInput("textOnly", true);
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const widths: number[] = [];
    const addAsync = async (): Promise<void> => {
      await wrapped.settledAsync();
      widths.push(Math.max(...wrapped.rows.map(t => t.textContent.length)));
    };
    await addAsync();
    await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 0, false, null, true), new CodeFold(2, 1, false, null, true));
    await addAsync();
    view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(1, 1, 1, 1), "\nc")]));
    await addAsync();
    view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(1, 1, 2, 1), "")]));
    await addAsync();
    const [plain, without, grown, shrunk] = widths;

    expect([without, shrunk]).toEqual([plain, plain]);
    expect(grown).toBeLessThan(plain ?? 0);
  });

  it.each([true, false])("keeps a fold's whole mark in a wrapped view, at every length of its heading line, where a press opens it, text only %s", async isTextOnly => {
    const lengths: readonly number[] = Array.from({ length: 60 }, (_, i) => i + 10);
    const view: EditorFixture = await EditorFixture.renderAsync(lengths.map(t => `${"x".repeat(t)}\nhidden`).join("\n"));
    view.host.style.height = "200rem";
    view.host.style.setProperty("--nol-code-editor-inset", "0");
    view.fixture.componentRef.setInput("textOnly", isTextOnly);
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, ...lengths.map((_, i) => new CodeFold(i * 2 + 1, 1, true, null, true)));
    await wrapped.settledAsync();
    await DomWait.untilAsync("every mark is drawn", () => view.all(".nol-code-editor-fold-mark").length === lengths.length);
    const right: number = view.scroller.getBoundingClientRect().left + view.scroller.clientWidth;
    const marks: readonly HTMLElement[] = view.all(".nol-code-editor-fold-mark");
    const rows: number = Math.max(...wrapped.rows.map(t => t.textContent.length));

    expect(lengths.some(t => t % rows === 0)).toBe(true);
    expect(marks.filter(t => t.getBoundingClientRect().right > right + 0.5).map(t => t.closest(".nol-code-editor-line")?.textContent)).toEqual([]);
    const full: number = lengths.findIndex(t => t % rows === 0);
    const box: DOMRect | undefined = marks[full]?.getBoundingClientRect();
    const hit: Element | null = Object.isUndefined(box) ? null : document.elementFromPoint(box.right - 1, box.top + box.height / 2);
    expect(hit === marks[full]).toBe(true);
    hit?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    expect(owner.asked).toEqual([full * 2 + 1]);
  });
});
