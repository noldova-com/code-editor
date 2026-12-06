/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ComponentFixture } from "@angular/core/testing";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import type { CodeTextComponent } from "../../../../src/app/components/code-text/code-text.component.ts";
import { CodeTextFixture } from "../../../fixtures/code-text.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { ScrollEnd } from "../../../fixtures/scroll-end.fixture.ts";

const MAC: boolean = navigator.platform.startsWith("Mac");
const MOD: string = MAC ? "Meta" : "Control";
const TO_END: string = MAC ? "{Meta>}{ArrowDown}{/Meta}" : "{Control>}{End}{/Control}";
const TO_START: string = MAC ? "{Meta>}{ArrowUp}{/Meta}" : "{Control>}{Home}{/Control}";

describe("CodeTextComponent's insets", () => {
  const modeAttribute: string = "data-nol-theme-mode";
  const modes: readonly string[] = ["Light", "Dark"];
  const names: readonly string[] = ["--nol-code-editor-inset", "--nol-code-editor-block-inset"];

  afterEach(() => {
    document.documentElement.removeAttribute(modeAttribute);
    for (const name of names)
      document.body.style.removeProperty(name);
  });

  const renderAsync = async (text: string, maxHeight: string | null): Promise<HTMLElement> => {
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render(text, null);
    const host: HTMLElement = fixture.nativeElement;
    if (!Object.isNull(maxHeight))
      host.style.setProperty("max-height", maxHeight);
    await fixture.whenStable();
    await DomWait.untilAsync("the first line shows", () => host.querySelectorAll(".nol-code-editor-line").length > 0);

    return host;
  };

  const scroller = (host: HTMLElement): HTMLElement => host.querySelector<HTMLElement>(".nol-code-editor-scroller") ?? expect.unreachable("The text view has no scroller.");
  const input = (host: HTMLElement): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>("textarea") ?? expect.unreachable("The text view has no input.");
  const lineBox = (host: HTMLElement, text: string): DOMRect =>
    [...host.querySelectorAll(".nol-code-editor-line")].find(t => t.textContent === text)?.getBoundingClientRect() ?? expect.unreachable(`The text view doesn't draw "${text}".`);
  const first = (host: HTMLElement, selector: string): DOMRect => host.querySelector(selector)?.getBoundingClientRect() ?? expect.unreachable(`The text view draws no ${selector}.`);

  for (const mode of modes)
    for (const inset of [null, "0.75rem"])
      it(`starts its selection and find matches where its text starts, with the inline inset ${inset ?? "unset"} (${mode})`, async () => {
        document.documentElement.setAttribute(modeAttribute, mode);
        if (!Object.isNull(inset))
          document.body.style.setProperty("--nol-code-editor-inset", inset);
        const host: HTMLElement = await renderAsync("alpha\nbeta", null);
        const edges: DOMRect = scroller(host).getBoundingClientRect();

        input(host).focus();
        await userEvent.keyboard(`{${MOD}>}a{/${MOD}}`);
        await DomWait.untilAsync("the selection shows", () => host.querySelectorAll(".nol-code-editor-selection").length > 0);
        const selected: DOMRect = first(host, ".nol-code-editor-selection");
        await userEvent.keyboard(`{${MOD}>}f{/${MOD}}`);
        await DomWait.untilAsync("the find bar opens", () => host.querySelector("noldova-find-bar") !== null);
        await userEvent.keyboard("beta");
        await DomWait.untilAsync("the match shows", () => host.querySelectorAll(".nol-code-editor-match").length > 0);
        const match: DOMRect = first(host, ".nol-code-editor-match");

        expect([PageStyle.rem(lineBox(host, "alpha").left - edges.left), PageStyle.rem(selected.left - lineBox(host, "alpha").left),
          PageStyle.rem(match.left - lineBox(host, "beta").left)]).toEqual([inset === null ? 0 : 0.75, 0, 0]);
      });

  const scrollToEndAsync = async (view: HTMLElement): Promise<void> => {
    let isScrolled: boolean = false;
    view.addEventListener("scroll", () => {
      isScrolled = true;
    }, { once: true });
    view.scrollTop = view.scrollHeight;
    await DomWait.untilScrolledAsync("the scroll to the end arrives", view, () => isScrolled);
  };

  for (const mode of modes)
    it(`scrolls a height-limited text from its top to its last line above the block inset and holds there, and reveals a moved selection inside the insets (${mode})`, async () => {
      document.documentElement.setAttribute(modeAttribute, mode);
      document.body.style.setProperty("--nol-code-editor-inset", "0.5rem");
      document.body.style.setProperty("--nol-code-editor-block-inset", "0.25rem");
      const lines: readonly string[] = Array.from({ length: 50 }, (_, i) => `line ${i}`);
      const host: HTMLElement = await renderAsync(lines.join("\n"), "10rem");
      const view: HTMLElement = scroller(host);
      const edges: DOMRect = view.getBoundingClientRect();

      const start: number = view.scrollTop;
      await scrollToEndAsync(view);
      const end: ScrollEnd = new ScrollEnd(view.scrollTop, view.scrollHeight - view.clientHeight, PageStyle.rem(edges.bottom - lineBox(host, "line 49").bottom));
      const firstInset: () => number = () => PageStyle.rem(lineBox(host, "line 0").top - edges.top);
      const lastInset: () => number = () => PageStyle.rem(edges.bottom - lineBox(host, "line 49").bottom);
      input(host).focus();
      await userEvent.keyboard(TO_END);
      await userEvent.keyboard(TO_START);
      await DomWait.untilScrolledAsync("the first line shows 0.25 rem below the top", view, () => firstInset() === 0.25);
      const top: number = firstInset();
      await userEvent.keyboard(TO_END);
      await DomWait.untilScrolledAsync("the last line shows 0.25 rem above the bottom", view, () => lastInset() === 0.25);

      expect([start, end.scrollTop, end.lastLineInset, top, lastInset(), view.getAttribute("tabindex")]).toEqual([0, end.largestScroll, 0.25, 0.25, 0.25, "0"]);
    });

  for (const mode of modes)
    it(`fills a host taller than its text, so its sideways scrollbar sits at the host's bottom edge, with its text at the insets (${mode})`, async () => {
      document.documentElement.setAttribute(modeAttribute, mode);
      document.body.style.setProperty("--nol-code-editor-inset", "0.75rem");
      document.body.style.setProperty("--nol-code-editor-block-inset", "0.25rem");
      const host: HTMLElement = await renderAsync("ours\na line long enough to scroll sideways in a box ten rem wide", null);
      host.style.setProperty("width", "10rem");
      host.style.setProperty("height", "8rem");
      const view: HTMLElement = scroller(host);
      const outer: DOMRect = host.getBoundingClientRect();
      const edges: DOMRect = view.getBoundingClientRect();

      expect([PageStyle.rem(outer.height), PageStyle.rem(edges.top - outer.top), PageStyle.rem(outer.bottom - edges.bottom), PageStyle.rem(outer.right - edges.right),
        view.scrollWidth > view.clientWidth, PageStyle.rem(lineBox(host, "ours").left - outer.left), PageStyle.rem(lineBox(host, "ours").top - outer.top)])
        .toEqual([8, 0, 0, 0, true, 0.75, 0.25]);
    });

  it("keeps a host sized by its content at its text's height and the block insets", async () => {
    document.body.style.setProperty("--nol-code-editor-block-inset", "0.25rem");
    const host: HTMLElement = await renderAsync("one\ntwo\nthree", null);
    const lineHeight: number = Number.parseFloat(getComputedStyle(host).lineHeight);
    const outer: DOMRect = host.getBoundingClientRect();

    expect([PageStyle.rem(outer.height - 3 * lineHeight), PageStyle.rem(outer.bottom - scroller(host).getBoundingClientRect().bottom)]).toEqual([0.5, 0]);
  });

  it("scrolls a text that fits alone but not with its block insets, as a tab stop, to its last line above the bottom inset", async () => {
    document.body.style.setProperty("--nol-code-editor-inset", "0.5rem");
    document.body.style.setProperty("--nol-code-editor-block-inset", "0.25rem");
    const host: HTMLElement = await renderAsync("one\ntwo\nthree", null);
    const view: HTMLElement = scroller(host);
    const lineHeight: number = Number.parseFloat(getComputedStyle(host).lineHeight);
    await DomWait.untilAsync("the view measures that its text fits", () => view.getAttribute("tabindex") === "-1");

    host.style.setProperty("max-height", `calc(${3 * lineHeight}px + 0.25rem)`);
    await DomWait.untilAsync("the view measures that its insets don't fit", () => view.getAttribute("tabindex") === "0");
    const edges: DOMRect = view.getBoundingClientRect();
    await scrollToEndAsync(view);

    expect([PageStyle.rem(edges.height - 3 * lineHeight), view.scrollTop > 0, view.scrollTop === view.scrollHeight - view.clientHeight,
      PageStyle.rem(edges.bottom - lineBox(host, "three").bottom), view.getAttribute("tabindex")]).toEqual([0.25, true, true, 0.25, "0"]);
  });
});
