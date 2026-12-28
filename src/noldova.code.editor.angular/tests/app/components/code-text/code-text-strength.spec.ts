/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ComponentFixture } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

import type { CodeTextComponent } from "../../../../src/app/components/code-text/code-text.component.ts";
import { CodeTextStrength } from "../../../../src/app/enums/code-text-strength.ts";
import { CodeTextFixture } from "../../../fixtures/code-text.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { PlatformFixture } from "../../../fixtures/platform.fixture.ts";
import { TinyTokenizer } from "../../../fixtures/tiny-tokenizer.fixture.ts";

describe("CodeTextComponent, the strength of its text", () => {
  it.each([["mac", "auto"], ["windows", "antialiased"], ["linux", "antialiased"]])(
    "draws its text as the kit does until its owner asks for strong text, which %s draws with %s, and changes at once while it is shown", async (platform, strong) => {
      PlatformFixture.use(platform);
      const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render("let a = 1;\nb", new TinyTokenizer());
      const host: HTMLElement = fixture.nativeElement;
      await DomWait.untilAsync("both lines show", () => host.querySelectorAll(".nol-code-editor-line span").length > 1);
      const drawn = (): readonly string[] =>
        [...new Set([...host.querySelectorAll(".nol-code-editor-line span")].map(t => getComputedStyle(t).getPropertyValue("-webkit-font-smoothing")))];
      expect(drawn()).toEqual(["antialiased"]);

      for (const [strength, smoothing] of [[CodeTextStrength.Strong, strong], [CodeTextStrength.Thin, "antialiased"]]) {
        fixture.componentRef.setInput("textStrength", strength);
        await fixture.whenStable();

        expect(drawn()).toEqual([smoothing]);
      }
    });
});
