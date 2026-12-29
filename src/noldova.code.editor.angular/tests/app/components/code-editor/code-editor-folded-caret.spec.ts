/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TextPosition, TextSelection } from "@noldova/code.editor";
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

  it("keeps a selection around a fold that closes, and shortens one that begins or ends in it to the heading line", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(8));
    const owner: FoldOwner = await FoldOwner.ofAsync(view.fixture, new CodeFold(1, 3, false, null, true));
    const kept: (readonly string[])[] = [];
    for (const [anchor, head] of [[0, 5], [2, 5], [0, 2]] as const) {
      await selectAsync(view, new TextPosition(anchor, 2), new TextPosition(head, 2));
      view.one(".nol-code-editor-fold-icon").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      await view.stableAsync();
      kept.push(view.carets());
      view.one(".nol-code-editor-fold-icon").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      await view.stableAsync();
    }

    expect([kept, owner.asked.length]).toEqual([[["0:2>5:2"], ["0:6>5:2"], ["0:2>0:6"]], 6]);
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
