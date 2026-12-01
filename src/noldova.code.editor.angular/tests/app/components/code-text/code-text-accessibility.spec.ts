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

describe("CodeTextComponent for assistive technology", () => {
  const lines: readonly string[] = Array.from({ length: 2000 }, (_, i) => `line ${i}`);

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

  it("is a region named for its language, whose drawn lines read as text and which offers no text box", async () => {
    await renderAsync(lines.join("\n"), "Rust", true);
    const nodes: readonly AccessibleNode[] = await AccessibleNode.pageAsync();

    expect(nodes.filter(t => t.role === "region").map(t => t.name)).toEqual(["Rust code"]);
    expect(nodes.filter(t => t.role === "StaticText").map(t => t.name)).toEqual(expect.arrayContaining(["line 0", "line 1"]));
    expect(nodes.filter(t => t.role === "textbox")).toEqual([]);
  });

  it("names a text with no language plain text", async () => {
    await renderAsync("line 0", null, false);
    const nodes: readonly AccessibleNode[] = await AccessibleNode.pageAsync();

    expect(nodes.filter(t => t.role === "region").map(t => t.name)).toEqual(["Text"]);
  });

  it("is a tab stop only while it scrolls, and takes the select-all key there", async () => {
    const before: HTMLButtonElement = button("Before");
    const after: HTMLButtonElement = button("After");
    document.body.prepend(before);
    const short: HTMLElement = await renderAsync("line 0", null, false);
    const long: HTMLElement = await renderAsync(lines.join("\n"), null, true);
    long.before(short);
    document.body.append(after);
    await DomWait.untilAsync("the short view measures its height again", () => scroller(short).clientHeight > 0 && scroller(short).getAttribute("tabindex") === null);

    before.focus();
    await userEvent.tab();
    const first: Element | null = document.activeElement;
    await userEvent.tab();
    const second: Element | null = document.activeElement;
    await userEvent.tab({ shift: true });
    await userEvent.keyboard(`{${MOD}>}a{/${MOD}}`);
    await DomWait.untilAsync("the selection shows", () => long.querySelector(".nol-code-editor-selection") !== null);

    expect([first, second]).toEqual([scroller(long), after]);
    expect(scroller(short).getAttribute("tabindex")).toBeNull();
    expect(document.activeElement).toBe(long.querySelector("textarea"));
  });
});
