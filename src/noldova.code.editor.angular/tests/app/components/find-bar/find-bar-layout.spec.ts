/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { SearchFixture } from "../../../fixtures/search.fixture.ts";

const MAC: boolean = navigator.platform.startsWith("Mac");
const MOD: string = MAC ? "Meta" : "Control";
const FIND: string = `{${MOD}>}f{/${MOD}}`;
const PARTS: string = "noldova-find-bar, noldova-find-bar input, noldova-find-bar button, noldova-find-bar [role=status]";

describe("FindBarComponent, its layout", () => {
  it("keeps every part in its place while the number of matches changes, with the number beside the field and steps only while there is a match", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync(`${"many many\n".repeat(24_155)}some some`);
    await userEvent.keyboard(FIND);
    await view.stableAsync();
    const states: Map<string, string> = new Map<string, string>();
    const canStep: boolean[] = [];
    const cutOff: string[] = [];
    const note = (): void => {
      const boxes: readonly DOMRect[] = view.all(PARTS).map(t => t.getBoundingClientRect());
      states.set(view.status, boxes.map(t => [t.left, t.top, t.width, t.height].join()).join(" "));
      const status: HTMLElement = view.one("[role=status]");
      if (status.scrollWidth > status.clientWidth)
        cutOff.push(view.status);
      canStep.push(!view.button("Previous match").disabled, !view.button("Next match").disabled);
    };

    note();
    await userEvent.fill(view.field("Find"), "some");
    await DomWait.untilAsync("the search counts every match", () => view.status === "1 of 2");
    note();
    await userEvent.fill(view.field("Find"), "many");
    await DomWait.untilAsync("the search counts every match", () => view.status === "1 of 48,310");
    view.select(601, 5, 601, 9);
    await view.stableAsync();
    note();
    await userEvent.click(view.button("Use regular expression"));
    await userEvent.fill(view.field("Find"), "(");
    note();

    expect([...states.keys()]).toEqual(["No results", "1 of 2", "1,204 of 48,310", "Invalid pattern"]);
    expect(new Set(states.values()).size).toBe(1);
    expect(canStep).toEqual([false, false, true, true, true, true, false, false]);
    const status: HTMLElement = view.one("[role=status]");
    expect(cutOff).toEqual([]);
    expect(PageStyle.rem(status.getBoundingClientRect().left - view.field("Find").getBoundingClientRect().right)).toBe(0.25);
    expect(getComputedStyle(status).textAlign).toBe("start");
  });

  it("opens and closes the replace row by its button, under the find field with the same edges, without losing what was typed", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync("foo bar");
    await userEvent.keyboard(FIND);
    await view.stableAsync();
    await userEvent.fill(view.field("Find"), "foo");
    const closed: DOMRect = view.field("Find").getBoundingClientRect();
    expect(view.button("Show Replace").getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(view.button("Show Replace"));
    await view.stableAsync();

    const find: DOMRect = view.field("Find").getBoundingClientRect();
    const replace: DOMRect = view.field("Replace").getBoundingClientRect();
    expect([find.left, find.top, find.width]).toEqual([closed.left, closed.top, closed.width]);
    expect([replace.left, replace.right]).toEqual([find.left, find.right]);
    expect(PageStyle.rem(replace.top - find.bottom)).toBe(0.25);
    expect(PageStyle.rem(view.button("Replace").getBoundingClientRect().left - replace.right)).toBe(0.25);
    expect(view.button("Hide Replace").getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(view.button("Hide Replace"));
    await userEvent.keyboard("{Enter}");
    await view.stableAsync();
    expect(view.all("input[aria-label=\"Replace\"]")).toEqual([]);
    expect([view.field("Find").value, view.status]).toEqual(["foo", "1 of 1"]);
  });

  it("shows the replacement again that it applies, once the replace row is opened after it was closed", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync("foo foo foo");
    await userEvent.keyboard(FIND);
    await view.stableAsync();
    await userEvent.fill(view.field("Find"), "foo");
    await userEvent.click(view.button("Show Replace"));
    await userEvent.fill(view.field("Replace"), "ab");
    const reopenAsync = async (): Promise<string> => {
      await userEvent.click(view.button("Hide Replace"));
      await userEvent.click(view.button("Show Replace"));
      await view.stableAsync();

      return view.field("Replace").value;
    };

    expect(await reopenAsync()).toBe("ab");
    await userEvent.click(view.button("Replace"));
    expect(view.document.text()).toBe("ab foo foo");
    await userEvent.clear(view.field("Replace"));
    expect(await reopenAsync()).toBe("");
    await userEvent.click(view.button("Replace all"));
    expect(view.document.text()).toBe("ab  ");
  });

  it("fits an editor of 20rem, the find field shorter before the number, and no button cut off", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync("foo ".repeat(12));
    await userEvent.keyboard(FIND);
    await view.stableAsync();
    await userEvent.fill(view.field("Find"), "foo");
    const field: HTMLElement = view.field("Find");
    const status: HTMLElement = view.one("[role=status]");
    const widths = async (width: string): Promise<readonly number[]> => {
      view.host.style.width = width;
      await view.stableAsync();

      return [field, status].map(t => PageStyle.rem(t.getBoundingClientRect().width));
    };

    expect(await widths("40rem")).toEqual([18, 6.6]);
    expect(await widths("30rem")).toEqual([expect.closeTo(12.5, 0), 6.6]);
    const narrow: readonly number[] = await widths("20rem");
    expect(narrow[0]).toBe(6.5);
    expect(view.status).toBe("1 of 12");
    expect(status.scrollWidth).toBeLessThanOrEqual(status.clientWidth);
    const host: DOMRect = view.host.getBoundingClientRect();
    const buttons: readonly DOMRect[] = view.all("noldova-find-bar button").map(t => t.getBoundingClientRect());
    expect(buttons.filter(t => t.left < host.left || t.right > host.right)).toEqual([]);
    expect(buttons.map(t => PageStyle.rem(t.width))).toEqual(Array.from({ length: 8 }, () => 1.5));
  });

  it("closes on Escape from any of its controls, unless the key was already used", async () => {
    const view: SearchFixture = await SearchFixture.renderAsync("foo bar");
    await userEvent.keyboard(FIND);
    await view.stableAsync();
    const used: KeyboardEvent = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    used.preventDefault();
    view.button("Match case").dispatchEvent(used);
    await view.stableAsync();
    expect(view.bar).not.toBeNull();

    view.button("Match case").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await view.stableAsync();
    expect(view.bar).toBeNull();
    expect(document.activeElement).toBe(view.one("textarea"));
  });
});
