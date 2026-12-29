/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ConditionValues, CoreCommands, CoreConditions, CoreContribution, EditorRegistries, type IKeyBindingRule, KeyBindingRule, KeyPress, TextPosition, TextSelection } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { CodeFold } from "../../../../src/app/models/folding/code-fold.ts";
import { CodeEditorContribution } from "../../../../src/app/services/code-editor-contribution.ts";
import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { ScrollKeys } from "../../../fixtures/scroll-keys.fixture.ts";
import { WrapFixture } from "../../../fixtures/wrap.fixture.ts";

describe("CodeEditorComponent scrolled with the keyboard", () => {
  const caretAt = (view: EditorFixture): string => `${view.editor.caret().line}:${view.editor.caret().column}`;

  it("binds the line and page keys of each platform, frees Ctrl+Up and Ctrl+Down from the document's ends, and takes an app's own key", () => {
    const registries: EditorRegistries = new EditorRegistries();
    registries.add(new CoreContribution(), new CodeEditorContribution());
    const conditions: ConditionValues = new ConditionValues(registries.conditions);
    const commands = (platform: string): readonly (readonly string[])[] => {
      conditions.set(CoreConditions.platform, platform);

      return ["ArrowUp", "ArrowDown", "PageUp", "PageDown"].map(key => [[true, false, false], [false, true, false], [false, false, true]]
        .map(([control = false, alt = false, meta = false]) => registries.keyBindings.matches(new KeyPress(key, key, false, control, alt, meta), conditions).select(t => t.command).toArray().join()));
    };
    const { scrollLineUp, scrollLineDown, scrollPageUp, scrollPageDown } = CodeEditorContribution;
    const others: readonly (readonly string[])[] = [[scrollLineUp.id, "", ""], [scrollLineDown.id, "", ""], ["", scrollPageUp.id, ""], ["", scrollPageDown.id, ""]];

    expect([commands("windows"), commands("linux")]).toEqual([others, others]);
    expect(commands("mac")).toEqual([["", "", CoreCommands.cursorTop.id], ["", "", CoreCommands.cursorBottom.id], [scrollLineUp.id, "", scrollPageUp.id], [scrollLineDown.id, "", scrollPageDown.id]]);
    registries.keyBindings.setUserRules(new List<IKeyBindingRule>([new KeyBindingRule("editor.scrollLineDown", "ctrl+alt+j")]));
    expect(registries.keyBindings.matches(new KeyPress("j", "KeyJ", false, true, true, false), conditions).select(t => t.command).toArray()).toEqual([scrollLineDown.id]);
  });

  it("scrolls by one line and by the whole lines in view, leaves the caret and the selection where they are, also out of view, and shows the caret again on typing", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(100));
    const line: number = view.lineBox(0).height;
    const page: number = Math.floor(view.scroller.clientHeight / line) * line;
    view.editor.focus();
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 1), new TextPosition(1, 4))]));
    const told: number = view.changes.length;
    const tops: number[] = [];
    for (const keys of [ScrollKeys.lineDown, ScrollKeys.lineDown, ScrollKeys.lineUp, ScrollKeys.pageDown, ScrollKeys.pageDown, ScrollKeys.pageUp]) {
      await userEvent.keyboard(keys);
      await view.stableAsync();
      tops.push(view.scroller.scrollTop);
    }

    [line, 2 * line, line, line + page, line + 2 * page, line + page].forEach((t, i) => expect(tops[i]).toBeCloseTo(t, 0));
    expect([view.changes.length, caretAt(view), view.carets()]).toEqual([told, "1:4", ["0:1>1:4"]]);
    await userEvent.keyboard("x");
    await view.stableAsync();
    expect([view.document.lineText(0), view.scroller.scrollTop]).toEqual(["lx 1", 0]);
  });

  it("moves one line for each repeat of a held key and stops at the document's ends", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(40));
    const line: number = view.lineBox(0).height;
    const steps = (down: boolean): readonly number[] => Array.from({ length: 60 }, () => {
      const from: number = view.editor.scrollPosition();
      ScrollKeys.hold(view.input, down);

      return Math.round((view.editor.scrollPosition() - from) * 100) / 100;
    });
    const largest: number = view.scroller.scrollHeight - view.scroller.clientHeight;
    const whole: number = Math.floor(largest / line);

    const down: readonly number[] = steps(true);
    await view.stableAsync();
    expect(view.scroller.scrollTop).toBeCloseTo(largest, 0);
    expect(new Set(down.slice(0, whole))).toEqual(new Set([Math.round(line * 100) / 100]));
    expect(down.slice(whole + 1).filter(t => t !== 0)).toEqual([]);
    const up: readonly number[] = steps(false);
    await view.stableAsync();
    expect(view.scroller.scrollTop).toBe(0);
    expect(new Set(up.slice(0, whole))).toEqual(new Set([Math.round(line * 100) / 100 * -1]));
    expect(up.slice(whole + 1).filter(t => t !== 0)).toEqual([]);
    expect(caretAt(view)).toBe("0:0");
  });

  it("goes on from where the browser has scrolled before it tells the view", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(100));
    const line: number = view.lineBox(0).height;

    view.scroller.scrollTop = 10 * line;
    ScrollKeys.hold(view.input, true);
    await view.stableAsync();

    expect(view.scroller.scrollTop).toBeCloseTo(11 * line, 0);
  });

  it.each<[string, (view: EditorFixture) => void]>([
    ["a key", view => ScrollKeys.hold(view.input, true)],
    ["the caret", view => view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(50, 0))]))]
  ])("tells a scroll by %s once, at once, and by the browser's event only what moved since, sideways too", async (_, scroll) => {
    const view: EditorFixture = await EditorFixture.renderAsync(Array.from({ length: 100 }, () => "wide ".repeat(100)).join("\n"));
    const line: number = view.lineBox(1).height;
    const told: number[] = [];
    const sideways: number[] = [];
    view.editor.scrollChange.subscribe(t => told.push(t));
    view.editor.sidewaysScroll.subscribe(t => sideways.push(t));
    const browserAsync = (): Promise<unknown> => new Promise<unknown>(resolve => view.scroller.addEventListener("scroll", resolve, { once: true }));

    let event: Promise<unknown> = browserAsync();
    scroll(view);
    const first: number = view.editor.scrollPosition();
    const atOnce: readonly number[] = [...told];
    await event;
    const after: readonly number[] = [...told];
    view.editor.scrollTo(0);
    await browserAsync();
    told.length = 0;
    event = browserAsync();
    scroll(view);
    view.scroller.scrollTop += line;
    view.scroller.scrollLeft = 20;
    await event;

    expect(first).toBeGreaterThan(0);
    expect([atOnce, after]).toEqual([[first], [first]]);
    expect(told).toEqual([first, view.editor.scrollPosition()]);
    expect(view.editor.scrollPosition()).toBeCloseTo(first + line, 0);
    expect(sideways).toEqual([20]);
  });

  it("moves by one row of a wrapped line, and past a collapsed fold as one row", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`${WrapFixture.words}\n${EditorFixture.lines(60)}`);
    const wrapped: WrapFixture = await WrapFixture.ofAsync(view);
    view.fixture.componentRef.setInput("folds", new List<CodeFold>([new CodeFold(1, 20, true, "Folded")]));
    await wrapped.settledAsync();
    const rows: readonly string[] = wrapped.rowsOf(0);
    const seen: string[] = [];
    for (let row: number = 0; row < rows.length; row++) {
      ScrollKeys.hold(view.input, true);
      await wrapped.settledAsync();
      seen.push(wrapped.topText);
    }

    expect(rows.length).toBeGreaterThan(3);
    expect(rows.at(-1)).toBe("Folded");
    expect(seen).toEqual([...rows.slice(1), "line 20"]);
  });
});
