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

import type { CodeTextComponent } from "../../src/app/components/code-text/code-text.component.ts";
import { CodeTextFixture } from "../fixtures/code-text.fixture.ts";
import { DomWait } from "../fixtures/dom-wait.fixture.ts";
import { TextRun } from "../fixtures/text-run.fixture.ts";
import { TimingLimit } from "../fixtures/timing-limit.fixture.ts";

const SCREEN_BUDGET_MILLISECONDS: number = 100;
const MEBIBYTES: number = 64;
const ROW: string = "const value = 0; let other = 1;";
const TIMEOUT: number = 120_000;

describe("CodeTextComponent on a 64 MiB text", () => {
  it("shows its first screen, and the screen a scroll to its end and back reaches, each within 100 ms times the shared timing limit factor", async () => {
    const rows: readonly string[] = Array.from({ length: Math.ceil(MEBIBYTES * 1024 * 1024 / (ROW.length + 1)) }, () => ROW);
    const text: string = ["line 0", ...rows, "last line"].join("\n");
    const limit: number = SCREEN_BUDGET_MILLISECONDS * TimingLimit.factor;

    const opened: number = performance.now();
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render(text, null);
    const host: HTMLElement = fixture.nativeElement;
    host.style.setProperty("max-height", "10rem");
    await fixture.whenStable();
    await DomWait.untilAsync("the first line shows", () => TextRun.runsOf(host).some(t => t.text === "line 0"));
    const open: number = performance.now() - opened;
    const view: HTMLElement = host.querySelector<HTMLElement>(".nol-code-editor-scroller") ?? expect.unreachable("The text view has no scroller.");
    const ended: number = performance.now();
    view.scrollTop = view.scrollHeight;
    await DomWait.untilAsync("the last line shows", () => TextRun.runsOf(host).some(t => t.text === "last line"));
    const end: number = performance.now() - ended;
    const returned: number = performance.now();
    view.scrollTop = 0;
    await DomWait.untilAsync("the first line shows again", () => TextRun.runsOf(host).some(t => t.text === "line 0"));
    const back: number = performance.now() - returned;

    expect(text.length).toBeGreaterThanOrEqual(MEBIBYTES * 1024 * 1024);
    expect([open, end, back].map(t => t < limit), `Milliseconds to the first screen, the end and back, at a limit of ${limit}: ${[open, end, back].map(t => Math.round(t)).join(", ")}`).toEqual([true, true, true]);
  }, TIMEOUT);
});
