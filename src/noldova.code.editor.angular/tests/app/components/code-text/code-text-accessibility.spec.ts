/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ComponentFixture } from "@angular/core/testing";
import { describe, expect, it, onTestFinished } from "vitest";
import { userEvent } from "vitest/browser";

import type { CodeTextComponent } from "../../../../src/app/components/code-text/code-text.component.ts";
import { AccessibleNode } from "../../../fixtures/accessible-node.fixture.ts";
import { CodeTextFixture } from "../../../fixtures/code-text.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { TextRun } from "../../../fixtures/text-run.fixture.ts";

const MOD: string = navigator.platform.startsWith("Mac") ? "Meta" : "Control";
const SCROLLER: string = ".nol-code-editor-scroller";
const DRAWN_LINES: number = 2000;

describe("CodeTextComponent for assistive technology", () => {
  const linesOf = (count: number): readonly string[] => Array.from({ length: count }, (_, i) => `line ${i}`);

  const renderAsync = async (text: string, language: string | null, limited: boolean): Promise<HTMLElement> => {
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.renderLanguage(text, language);
    const host: HTMLElement = fixture.nativeElement;
    if (limited)
      host.style.setProperty("max-height", "10rem");
    await fixture.whenStable();
    await DomWait.untilAsync("the first line shows", () => TextRun.runsOf(host).some(t => t.text === "line 0"));

    return host;
  };

  const scroller = (host: HTMLElement): HTMLElement => host.querySelector<HTMLElement>(SCROLLER) ?? expect.unreachable("The text view has no scroller.");

  const button = (name: string): HTMLButtonElement => {
    const element: HTMLButtonElement = document.createElement("button");
    element.textContent = name;
    onTestFinished(() => element.remove());

    return element;
  };

  it("is a region named for its language, with every line of a 2,000-line text read as text in browse mode, no description and no text box", async () => {
    const lines: readonly string[] = linesOf(DRAWN_LINES);
    await renderAsync(lines.join("\n"), "Rust", true);
    const nodes: readonly AccessibleNode[] = await AccessibleNode.pageAsync();
    const regions: readonly AccessibleNode[] = nodes.filter(t => t.role === "region");

    expect(regions.map(t => [t.name, t.description])).toEqual([["Rust code", ""]]);
    expect(nodes.filter(t => t.role === "StaticText").map(t => t.name)).toEqual(lines);
    expect(nodes.filter(t => t.role === "textbox")).toEqual([]);
  });

  it("describes a longer text's region with its line count and how to read past the lines shown", async () => {
    await renderAsync(linesOf(DRAWN_LINES + 1).join("\n"), null, true);
    const nodes: readonly AccessibleNode[] = await AccessibleNode.pageAsync();

    expect(nodes.filter(t => t.role === "region").map(t => [t.name, t.description])).toEqual([["Text", "2,001 lines; focus it and scroll to read past the lines shown"]]);
  });

  it("names a text with no language plain text", async () => {
    await renderAsync("line 0", null, false);
    const nodes: readonly AccessibleNode[] = await AccessibleNode.pageAsync();

    expect(nodes.filter(t => t.role === "region").map(t => t.name)).toEqual(["Text"]);
  });

  it("is a tab stop when a line is wider than the view, which then scrolls sideways", async () => {
    const host: HTMLElement = await renderAsync(["line 0", "x".repeat(300), "line 2"].join("\n"), null, false);
    host.style.setProperty("width", "10rem");
    host.style.setProperty("height", "10rem");
    await DomWait.untilAsync("the view becomes a tab stop", () => scroller(host).getAttribute("tabindex") === "0");

    expect(scroller(host).scrollWidth).toBeGreaterThan(scroller(host).clientWidth);
    expect(scroller(host).scrollHeight).toBe(scroller(host).clientHeight);
  });

  it("is a tab stop only while it scrolls, and keeps the focus on its region for select all and copy", async () => {
    const lines: readonly string[] = linesOf(DRAWN_LINES);
    const before: HTMLButtonElement = button("Before");
    const after: HTMLButtonElement = button("After");
    document.body.prepend(before);
    const short: HTMLElement = await renderAsync("line 0", null, false);
    const long: HTMLElement = await renderAsync(lines.join("\n"), null, true);
    long.before(short);
    document.body.append(after);
    await DomWait.untilAsync("the short view measures its height again", () => scroller(short).clientHeight > 0 && Object.isNull(scroller(short).getAttribute("tabindex")));

    before.focus();
    await userEvent.tab();
    const first: Element | null = document.activeElement;
    await userEvent.tab();
    const second: Element | null = document.activeElement;
    await userEvent.tab({ shift: true });
    await userEvent.keyboard(`{${MOD}>}a{/${MOD}}`);
    await DomWait.untilAsync("the selection shows", () => !Object.isNull(long.querySelector(".nol-code-editor-selection")));
    const data: DataTransfer = new DataTransfer();
    const copy: ClipboardEvent = new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true });
    scroller(long).dispatchEvent(copy);

    expect([first, second]).toEqual([scroller(long), after]);
    expect(scroller(short).getAttribute("tabindex")).toBeNull();
    expect([document.activeElement, scroller(long).closest("[aria-hidden]")]).toEqual([scroller(long), null]);
    expect([copy.defaultPrevented, data.getData("text/plain")]).toEqual([true, lines.join("\n")]);
  });

  it("leaves a copy that starts on a line inside the region to the browser, even with the whole text selected", async () => {
    const host: HTMLElement = await renderAsync(linesOf(20).join("\n"), null, true);
    await DomWait.untilAsync("the view becomes a tab stop", () => scroller(host).getAttribute("tabindex") === "0");
    scroller(host).focus();
    await userEvent.keyboard(`{${MOD}>}a{/${MOD}}`);
    await DomWait.untilAsync("the selection shows", () => !Object.isNull(host.querySelector(".nol-code-editor-selection")));
    const line: HTMLElement = Array.from(scroller(host).querySelectorAll<HTMLElement>("*")).find(t => t.childElementCount === 0 && t.textContent === "line 5")
      ?? expect.unreachable("No element shows line 5.");
    const data: DataTransfer = new DataTransfer();
    const copy: ClipboardEvent = new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true });
    line.dispatchEvent(copy);

    expect([copy.defaultPrevented, data.types]).toEqual([false, []]);
  });
});
