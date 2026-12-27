/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextDocument, TextEdit, TextRange, UndoHistory } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { SearchFixture } from "../../../fixtures/search.fixture.ts";

const MAC: boolean = navigator.platform.startsWith("Mac");
const MOD: string = MAC ? "Meta" : "Control";
const FIND: string = `{${MOD}>}f{/${MOD}}`;
const REPLACE: string = MAC ? "{Meta>}{Alt>}f{/Alt}{/Meta}" : "{Control>}h{/Control}";
const SCOPE: string = "Find in selection";

describe("FindBarComponent, find in selection", () => {
  it("counts and steps through only the matches in the selected part of a line, also once the search moved the selection, until it is pressed again", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync("foo foo foo foo\nfoo");
    view.select(0, 2, 0, 12);
    await userEvent.keyboard(FIND);
    await view.stableAsync();
    await userEvent.fill(view.field("Find"), "foo");
    expect([view.status, view.button(SCOPE).disabled, view.button(SCOPE).getAttribute("aria-pressed")]).toEqual(["2 of 5", false, "false"]);

    await userEvent.click(view.button(SCOPE));
    expect([view.status, view.selected, view.button(SCOPE).getAttribute("aria-pressed")]).toEqual(["1 of 2", "0:4>0:7", "true"]);
    expect(view.scopeLines()).toEqual(["0:10"]);
    await userEvent.click(view.button("Next match"));
    expect([view.status, view.selected]).toEqual(["2 of 2", "0:8>0:11"]);
    await userEvent.click(view.button("Next match"));
    expect([view.status, view.selected]).toEqual(["1 of 2", "0:4>0:7"]);

    await userEvent.click(view.button(SCOPE));
    expect([view.status, view.scopeLines(), view.button(SCOPE).disabled]).toEqual(["2 of 5", [], false]);
    await userEvent.click(view.button(SCOPE));
    expect([view.status, view.scopeLines()]).toEqual(["1 of 2", ["0:10"]]);
  });

  it("takes the lines of a selection over several whole, and counts what an edit inside them brings or takes away", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync("foo\nfoo a\nb foo\nfoo");
    view.select(1, 2, 3, 0);
    await userEvent.keyboard(FIND);
    await view.stableAsync();
    await userEvent.click(view.button(SCOPE));
    await userEvent.fill(view.field("Find"), "foo");
    expect([view.status, view.selected]).toEqual(["2 of 2", "2:2>2:5"]);

    view.select(1, 5, 1, 5);
    view.editor.focus();
    await userEvent.keyboard(" foo{Enter}foo");
    await view.stableAsync();
    expect([view.status, view.document.text()]).toEqual(["? of 4", "foo\nfoo a foo\nfoo\nb foo\nfoo"]);
    view.select(1, 0, 1, 4);
    await userEvent.keyboard("{Delete}");
    await view.stableAsync();
    expect(view.status).toBe("? of 3");
  });

  it("replaces every match in the selected lines and none outside them, as one undo step", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync("foo\nfoo foo\nfoo\nfoo");
    view.select(1, 0, 2, 3);
    await userEvent.keyboard(REPLACE);
    await view.stableAsync();
    await userEvent.fill(view.field("Find"), "foo");
    await userEvent.click(view.button(SCOPE));
    await userEvent.fill(view.field("Replace"), "ab");
    await userEvent.click(view.button("Replace"));
    expect([view.document.text(), view.status]).toEqual(["foo\nab foo\nfoo\nfoo", "1 of 2"]);
    await userEvent.click(view.button("Replace all"));
    await view.stableAsync();
    expect([view.document.text(), view.status]).toEqual(["foo\nab ab\nab\nfoo", "No results"]);
    expect([view.button("Next match").disabled, view.button("Previous match").disabled, view.button(SCOPE).disabled]).toEqual([true, true, false]);

    view.editor.focus();
    await userEvent.keyboard(`{${MOD}>}z{/${MOD}}`);
    await view.stableAsync();
    expect(view.document.text()).toBe("foo\nab foo\nfoo\nfoo");
  });

  it("finds the selected text itself where a match before it overlaps it", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync("a a a");
    view.select(0, 2, 0, 5);
    await userEvent.keyboard(FIND);
    await view.stableAsync();
    await userEvent.click(view.button(SCOPE));

    expect([view.field("Find").value, view.status, view.selected]).toEqual(["a a", "1 of 1", "0:2>0:5"]);
  });

  it("keeps the person's selection while an edit elsewhere or its own Replace moves the match, until they select anew", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync("x\nfoo bar foo\nfoo");
    view.select(1, 0, 1, 11);
    await userEvent.keyboard(REPLACE);
    await view.stableAsync();
    await userEvent.fill(view.field("Find"), "foo");
    view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(0, 0, 0, 0), "y\n")]));
    await view.stableAsync();
    expect([view.status, view.button(SCOPE).disabled]).toEqual(["1 of 3", false]);
    await userEvent.fill(view.field("Replace"), "ab");
    await userEvent.click(view.button("Replace"));
    await view.stableAsync();
    expect([view.document.text(), view.button(SCOPE).disabled]).toEqual(["y\nx\nab bar foo\nfoo", false]);

    await userEvent.click(view.button(SCOPE));
    expect([view.status, view.selected, view.scopeLines()]).toEqual(["1 of 1", "2:7>2:10", ["2:10"]]);
    await userEvent.click(view.button(SCOPE));
    view.select(2, 0, 2, 0);
    await view.stableAsync();
    expect(view.button(SCOPE).disabled).toBe(true);
  });

  it("is offered only with a selection of more than a word, and is let go of with the bar, a new selection and a new document", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync("foo bar foo\nfoo");
    await userEvent.keyboard(FIND);
    await view.stableAsync();
    const offered = async (startLine: number, startColumn: number, endLine: number, endColumn: number): Promise<boolean> => {
      view.select(startLine, startColumn, endLine, endColumn);
      await view.stableAsync();

      return !view.button(SCOPE).disabled;
    };
    expect([await offered(0, 0, 0, 0), await offered(0, 0, 0, 3), await offered(0, 3, 0, 8), await offered(0, 0, 0, 7), await offered(0, 9, 1, 1)])
      .toEqual([false, false, false, true, true]);

    view.field("Find").focus();
    await userEvent.fill(view.field("Find"), "foo");
    await userEvent.click(view.button(SCOPE));
    expect(view.status).toBe("3 of 3");
    await userEvent.click(view.button(SCOPE));
    expect(await offered(1, 0, 1, 0)).toBe(false);

    expect(await offered(0, 0, 0, 7)).toBe(true);
    await userEvent.click(view.button(SCOPE));
    expect([view.status, view.scopeLines()]).toEqual(["1 of 1", ["0:7"]]);
    const other: TextDocument = TextDocument.fromText("foo foo");
    view.fixture.componentRef.setInput("document", other);
    view.fixture.componentRef.setInput("history", new UndoHistory(other));
    await view.stableAsync();
    expect([view.status, view.scopeLines(), view.button(SCOPE).disabled]).toEqual(["? of 2", [], true]);

    view.select(0, 0, 0, 7);
    await view.stableAsync();
    await userEvent.click(view.button(SCOPE));
    await userEvent.click(view.button("Close"));
    await view.stableAsync();
    await userEvent.keyboard(FIND);
    await view.stableAsync();
    expect([view.status, view.scopeLines(), view.button(SCOPE).getAttribute("aria-pressed")]).toEqual(["1 of 2", [], "false"]);
  });
});
