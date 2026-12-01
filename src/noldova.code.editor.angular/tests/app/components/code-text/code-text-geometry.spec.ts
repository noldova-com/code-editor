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

import type { CodeTextComponent } from "../../../../src/app/components/code-text/code-text.component.ts";
import { CodeTextFixture } from "../../../fixtures/code-text.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { StyleColor } from "../../../fixtures/style-color.fixture.ts";
import { TextRun } from "../../../fixtures/text-run.fixture.ts";
import { TinyTokenizer } from "../../../fixtures/tiny-tokenizer.fixture.ts";

describe("CodeTextComponent's geometry", () => {
  const modeAttribute: string = "data-nol-theme-mode";
  const modes: readonly string[] = ["Light", "Dark"];
  const lineHeight: number = 21;
  const long: string = "x".repeat(300);
  const styles: ReadonlyMap<string, string> = new Map([["width", "20rem"], ["color", "rgb(1, 2, 3)"], ["font-size", "15px"], ["line-height", `${lineHeight}px`]]);

  afterEach(() => {
    document.documentElement.removeAttribute(modeAttribute);
    for (const name of styles.keys())
      document.body.style.removeProperty(name);
  });

  const renderAsync = async (text: string, tokenizer: TinyTokenizer | null, last: string): Promise<HTMLElement> => {
    for (const [name, value] of styles)
      document.body.style.setProperty(name, value);
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render(text, tokenizer);
    const host: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();
    await DomWait.untilAsync(`the text view shows "${last}"`, () => TextRun.runsOf(host).some(t => t.text.endsWith(last)));

    return host;
  };

  const monospace = (host: HTMLElement): string => {
    const probe: HTMLSpanElement = document.createElement("span");
    probe.style.setProperty("font-family", "var(--nol-font-mono)");
    host.append(probe);
    const family: string = getComputedStyle(probe).fontFamily;
    probe.remove();

    return family;
  };

  for (const mode of modes)
    it(`lays its lines out from its own top-left edge, one a row at the line height it inherits, unwrapped, in the color and size it inherits, on no background (${mode})`, async () => {
      document.documentElement.setAttribute(modeAttribute, mode);
      const host: HTMLElement = await renderAsync(`short\n\n${long}\nlast`, null, "last");
      const box: DOMRect = host.getBoundingClientRect();
      const container: DOMRect = (host.parentElement ?? host).getBoundingClientRect();
      const runs: readonly TextRun[] = TextRun.runsOf(host);
      const first: TextRun = runs[0] ?? expect.unreachable("The text view shows no text.");
      const style: CSSStyleDeclaration = getComputedStyle(host);

      expect(runs.map(t => t.text)).toEqual(["short", long, "last"]);
      expect(runs.map(t => Math.round(t.top - first.top))).toEqual([0, 2 * lineHeight, 3 * lineHeight]);
      expect(runs.map(t => Math.round(t.height))).toEqual([first.height, first.height, first.height].map(t => Math.round(t)));
      expect(Math.abs(first.top - box.top - (lineHeight - first.height) / 2)).toBeLessThanOrEqual(0.5);
      expect(runs.map(t => Math.round(t.left - box.left))).toEqual([0, 0, 0]);
      expect([Math.round(box.left - container.left), Math.round(box.top - container.top), Math.round(box.width - container.width), Math.round(box.height)])
        .toEqual([0, 0, 0, 4 * lineHeight]);
      expect(runs.map(t => [t.color, t.fontSize, t.fontFamily])).toEqual(runs.map(() => ["rgb(1, 2, 3)", "15px", monospace(host)]));
      expect([style.backgroundColor, style.borderTopWidth, style.borderLeftWidth, style.outlineStyle]).toEqual(["rgba(0, 0, 0, 0)", "0px", "0px", "none"]);
    });

  for (const mode of modes)
    it(`colors a token with its kind's code color from the kit (${mode})`, async () => {
      document.documentElement.setAttribute(modeAttribute, mode);
      const host: HTMLElement = await renderAsync("let a = 1;\nx /* open", new TinyTokenizer(), "/* open");
      const colors: ReadonlyMap<string, string> = new Map(TextRun.runsOf(host).map(t => [t.text.trim(), t.color]));

      expect([colors.get("let"), colors.get("a = 1;"), colors.get("/* open")])
        .toEqual([PageStyle.styleOf(StyleColor.Text, "--nol-code-keyword", host), "rgb(1, 2, 3)", PageStyle.styleOf(StyleColor.Text, "--nol-code-comment", host)]);
    });
});
