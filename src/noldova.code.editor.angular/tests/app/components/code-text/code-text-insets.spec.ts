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

  for (const mode of modes)
    it(`scrolls a height-limited text to its last line above the block inset, holds that scroll, and reveals a moved selection inside the insets (${mode})`, async () => {
      document.documentElement.setAttribute(modeAttribute, mode);
      document.body.style.setProperty("--nol-code-editor-inset", "0.5rem");
      document.body.style.setProperty("--nol-code-editor-block-inset", "0.25rem");
      const lines: readonly string[] = Array.from({ length: 50 }, (_, i) => `line ${i}`);
      const host: HTMLElement = await renderAsync(lines.join("\n"), "10rem");
      const view: HTMLElement = scroller(host);
      const edges: DOMRect = view.getBoundingClientRect();

      input(host).focus();
      await userEvent.keyboard(TO_END);
      await DomWait.untilAsync("the last line shows", () => [...host.querySelectorAll(".nol-code-editor-line")].some(t => t.textContent === "line 49"));
      const revealed: number = PageStyle.rem(edges.bottom - lineBox(host, "line 49").bottom);
      view.scrollTop = view.scrollHeight;
      view.dispatchEvent(new Event("scroll"));
      const end: number = view.scrollTop;
      const largest: number = view.scrollHeight - view.clientHeight;
      const last: DOMRect = lineBox(host, "line 49");
      await userEvent.keyboard(TO_START);
      await DomWait.untilAsync("the first line shows", () => [...host.querySelectorAll(".nol-code-editor-line")].some(t => t.textContent === "line 0"));

      expect([revealed, end, PageStyle.rem(edges.bottom - last.bottom), PageStyle.rem(lineBox(host, "line 0").top - edges.top), view.getAttribute("tabindex")])
        .toEqual([0.25, largest, 0.25, 0.25, "0"]);
    });

  it("doesn't scroll a text that fits with its insets, and isn't a tab stop", async () => {
    document.body.style.setProperty("--nol-code-editor-inset", "0.5rem");
    document.body.style.setProperty("--nol-code-editor-block-inset", "0.25rem");
    const host: HTMLElement = await renderAsync("one\ntwo\nthree", "10rem");
    const view: HTMLElement = scroller(host);
    const lineHeight: number = Number.parseFloat(getComputedStyle(host).lineHeight);
    await DomWait.untilAsync("the view measures that its text fits", () => view.getAttribute("tabindex") === "-1");

    expect([view.scrollHeight - view.clientHeight, PageStyle.rem(view.clientHeight - 3 * lineHeight), view.getAttribute("tabindex")]).toEqual([0, 0.5, "-1"]);
  });
});
