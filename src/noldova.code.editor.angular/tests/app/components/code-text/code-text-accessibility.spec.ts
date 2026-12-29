/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ComponentFixture } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { CodeEditorComponent } from "../../../../src/app/components/code-editor/code-editor.component.ts";
import type { CodeTextComponent } from "../../../../src/app/components/code-text/code-text.component.ts";
import { AccessibleNode } from "../../../fixtures/accessible-node.fixture.ts";
import { CodeTextFixture } from "../../../fixtures/code-text.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { ScrollKeys } from "../../../fixtures/scroll-keys.fixture.ts";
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

  const lineOf = (host: HTMLElement, text: string): HTMLElement => Array.from(scroller(host).querySelectorAll<HTMLElement>("*"))
    .find(t => t.childElementCount === 0 && t.textContent === text) ?? expect.unreachable(`No element shows ${text}.`);

  const copyAll = (host: HTMLElement): string => {
    const data: DataTransfer = new DataTransfer();
    scroller(host).dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));

    return data.getData("text/plain");
  };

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
    await DomWait.untilAsync("the short view measures its height again", () => scroller(short).clientHeight > 0 && scroller(short).getAttribute("tabindex") === "-1");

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
    expect(scroller(short).getAttribute("tabindex")).toBe("-1");
    expect([document.activeElement, scroller(long).closest("[aria-hidden]")]).toEqual([scroller(long), null]);
    expect([copy.defaultPrevented, data.getData("text/plain")]).toEqual([true, lines.join("\n")]);
  });

  it("scrolls by a line and by a page with the editor's keys while the region itself has the focus", async () => {
    const host: HTMLElement = await renderAsync(linesOf(DRAWN_LINES + 1).join("\n"), null, true);
    const region: HTMLElement = scroller(host);
    const line: number = lineOf(host, "line 1").getBoundingClientRect().top - lineOf(host, "line 0").getBoundingClientRect().top;
    const drawn = (text: string): boolean => TextRun.runsOf(host).some(t => t.text === text);
    await DomWait.untilAsync("the view draws the lines of its limited height", () => drawn("line 12") && !drawn("line 40"));
    const page: number = Math.floor(region.clientHeight / line) * line;
    region.focus();

    for (const [keys, top] of [[ScrollKeys.pageDown, page], [ScrollKeys.lineDown, page + line], [ScrollKeys.pageUp, line], [ScrollKeys.lineUp, 0]] as const) {
      await userEvent.keyboard(keys);
      await vi.waitFor(() => expect(region.scrollTop).toBeCloseTo(top, 0));
    }

    expect(page).toBeGreaterThan(line);
    expect(document.activeElement).toBe(region);
  });

  it("leaves a copy that starts on a line inside the region to the browser, even with the whole text selected", async () => {
    const host: HTMLElement = await renderAsync(linesOf(20).join("\n"), null, true);
    await DomWait.untilAsync("the view becomes a tab stop", () => scroller(host).getAttribute("tabindex") === "0");
    scroller(host).focus();
    await userEvent.keyboard(`{${MOD}>}a{/${MOD}}`);
    await DomWait.untilAsync("the selection shows", () => !Object.isNull(host.querySelector(".nol-code-editor-selection")));
    const line: HTMLElement = lineOf(host, "line 5");
    const data: DataTransfer = new DataTransfer();
    const copy: ClipboardEvent = new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true });
    line.dispatchEvent(copy);

    expect([copy.defaultPrevented, data.types]).toEqual([false, []]);
  });

  it("puts the focus on the region, not its hidden text box, when a click places the caret, in a view that scrolls and in one that doesn't", async () => {
    const long: HTMLElement = await renderAsync(linesOf(20).join("\n"), null, true);
    await DomWait.untilAsync("the view becomes a tab stop", () => scroller(long).getAttribute("tabindex") === "0");
    await userEvent.click(lineOf(long, "line 5"));
    const focusedLong: Element | null = document.activeElement;
    const short: HTMLElement = await renderAsync("line 0", null, false);
    await userEvent.click(lineOf(short, "line 0"));

    expect([focusedLong, focusedLong?.closest("[aria-hidden]")]).toEqual([scroller(long), null]);
    expect([document.activeElement, document.activeElement?.closest("[aria-hidden]"), scroller(short).getAttribute("tabindex")]).toEqual([scroller(short), null, "-1"]);
  });

  it("says it has the focus while its region or anything inside it holds it, and not once the focus leaves", async () => {
    const outside: HTMLButtonElement = button("Outside");
    document.body.append(outside);
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.renderLanguage(linesOf(20).join("\n"), null);
    const host: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();
    await DomWait.untilAsync("the first line shows", () => TextRun.runsOf(host).some(t => t.text === "line 0"));
    const editor: CodeEditorComponent = fixture.debugElement.query(By.directive(CodeEditorComponent)).injector.get(CodeEditorComponent);
    const textBox: HTMLElement = host.querySelector<HTMLElement>(".nol-code-editor-input") ?? expect.unreachable("The text view has no text box.");

    outside.focus();
    const before: boolean = editor.hasFocus();
    editor.focus();
    const onRegion: [Element | null, boolean] = [document.activeElement, editor.hasFocus()];
    textBox.focus();
    const inside: boolean = editor.hasFocus();
    outside.focus();

    expect([before, onRegion, inside, editor.hasFocus()]).toEqual([false, [scroller(host), true], true, false]);
  });

  it("selects the lines a drag crosses and keeps the focus on the region", async () => {
    const host: HTMLElement = await renderAsync(linesOf(20).join("\n"), null, true);
    const first: DOMRect = lineOf(host, "line 0").getBoundingClientRect();
    const last: DOMRect = lineOf(host, "line 2").getBoundingClientRect();

    lineOf(host, "line 0").dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: first.left + 1, clientY: first.top + first.height / 2, bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent("mousemove", { clientX: last.right, clientY: last.top + last.height / 2, bubbles: true }));
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    await DomWait.untilAsync("the selection shows", () => !Object.isNull(host.querySelector(".nol-code-editor-selection")));

    expect([copyAll(host), document.activeElement]).toEqual(["line 0\nline 1\nline 2", scroller(host)]);
  });
});
