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
import { LargeFileRun } from "../fixtures/large-file-run.fixture.ts";
import { StepBudget } from "../fixtures/step-budget.fixture.ts";
import type { StepMeasure } from "../fixtures/step-measure.fixture.ts";
import { TextRun } from "../fixtures/text-run.fixture.ts";
import { TimingLimit } from "../fixtures/timing-limit.fixture.ts";

const SCREEN_BUDGET_MILLISECONDS: number = 100;
const MEBIBYTES: number = 64;
const ROW: string = "const value = 0; let other = 1;";
const TIMEOUT: number = 120_000;
const TO_END: string = "a scroll to the end";
const BACK: string = "a scroll back to the start";
const FIRST_SCREEN: string = "the first screen";

describe("CodeTextComponent on a 64 MiB text", () => {
  it("shows its first screen and the one a scroll to its end or back reaches within 100 ms, a scroll frame's work within 16 ms and no scroll task over 50 ms, times the limit factor", async () => {
    const rows: readonly string[] = Array.from({ length: Math.ceil(MEBIBYTES * 1024 * 1024 / (ROW.length + 1)) }, () => ROW);
    const text: string = ["line 0", ...rows, "last line"].join("\n");
    const factor: number = TimingLimit.factor;
    const rendered: ComponentFixture<CodeTextComponent>[] = [];

    const first: StepMeasure = await LargeFileRun.measureAsync(FIRST_SCREEN, async () => {
      const shown: ComponentFixture<CodeTextComponent> = CodeTextFixture.render(text, null);
      const element: HTMLElement = shown.nativeElement;
      rendered.push(shown);
      element.style.setProperty("max-height", "10rem");
      await shown.whenStable();
      await DomWait.untilAsync("the first line shows", () => TextRun.runsOf(element).some(t => t.text === "line 0"));
    });
    const fixture: ComponentFixture<CodeTextComponent> = rendered[0] ?? expect.unreachable("The text view did not render.");
    const host: HTMLElement = fixture.nativeElement;
    const view: HTMLElement = host.querySelector<HTMLElement>(".nol-code-editor-scroller") ?? expect.unreachable("The text view has no scroller.");
    const frames: StepMeasure = await LargeFileRun.scrollFramesAsync(LargeFileRun.SCROLL_FRAME, view, fixture);
    const end: StepMeasure = await LargeFileRun.measureAsync(TO_END, async () => {
      view.scrollTop = view.scrollHeight;
      await DomWait.untilAsync("the last line shows", () => TextRun.runsOf(host).some(t => t.text === "last line"));
    });
    const back: StepMeasure = await LargeFileRun.measureAsync(BACK, async () => {
      view.scrollTop = 0;
      await DomWait.untilAsync("the first line shows again", () => TextRun.runsOf(host).some(t => t.text === "line 0"));
    });

    expect(text.length).toBeGreaterThanOrEqual(MEBIBYTES * 1024 * 1024);
    expect(StepBudget.overTotal([first, end, back], SCREEN_BUDGET_MILLISECONDS, factor), `Over the screen budget at a limit factor of ${factor}`).toEqual([]);
    expect(StepBudget.overBudget([frames, end, back], factor), `Over budget at a limit factor of ${factor}`).toEqual([]);
  }, TIMEOUT);
});
