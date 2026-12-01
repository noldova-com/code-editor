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
import { StepMeasure } from "../fixtures/step-measure.fixture.ts";
import { TextRun } from "../fixtures/text-run.fixture.ts";
import { TimingLimit } from "../fixtures/timing-limit.fixture.ts";

const SCREEN_BUDGET_MILLISECONDS: number = 100;
const MEBIBYTES: number = 64;
const ROW: string = "const value = 0; let other = 1;";
const TIMEOUT: number = 120_000;
const SCROLL_FRAMES: number = 30;
const SCROLL_STEP: number = 100;
const TO_END: string = "a scroll to the end";
const BACK: string = "a scroll back to the start";

function nextFrameAsync(): Promise<void> {
  return new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
}

async function scrollFramesAsync(fixture: ComponentFixture<CodeTextComponent>, view: HTMLElement): Promise<StepMeasure> {
  let slowest: number = 0;
  const before: number = view.scrollTop;
  const measure: StepMeasure = await LargeFileRun.measureAsync(LargeFileRun.SCROLL_FRAME, async () => {
    for (let frame: number = 0; frame < SCROLL_FRAMES; frame++) {
      const start: number = performance.now();
      view.scrollTop += SCROLL_STEP;
      view.dispatchEvent(new Event("scroll"));
      fixture.detectChanges();
      view.getBoundingClientRect();
      slowest = Math.max(slowest, performance.now() - start);
      await nextFrameAsync();
    }
  });
  expect(Math.round(view.scrollTop - before)).toBe(SCROLL_FRAMES * SCROLL_STEP);

  return new StepMeasure(measure.name, slowest, measure.longestTask);
}

describe("CodeTextComponent on a 64 MiB text", () => {
  it("shows its first screen, and the screen a scroll to its end and back reaches, each within 100 ms, keeps a scroll frame's work within 16 ms and blocks the page for no scroll over 50 ms, each times the shared timing limit factor", async () => {
    const rows: readonly string[] = Array.from({ length: Math.ceil(MEBIBYTES * 1024 * 1024 / (ROW.length + 1)) }, () => ROW);
    const text: string = ["line 0", ...rows, "last line"].join("\n");
    const factor: number = TimingLimit.factor;
    const limit: number = SCREEN_BUDGET_MILLISECONDS * factor;

    const opened: number = performance.now();
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render(text, null);
    const host: HTMLElement = fixture.nativeElement;
    host.style.setProperty("max-height", "10rem");
    await fixture.whenStable();
    await DomWait.untilAsync("the first line shows", () => TextRun.runsOf(host).some(t => t.text === "line 0"));
    const open: number = performance.now() - opened;
    const view: HTMLElement = host.querySelector<HTMLElement>(".nol-code-editor-scroller") ?? expect.unreachable("The text view has no scroller.");
    const frames: StepMeasure = await scrollFramesAsync(fixture, view);
    const end: StepMeasure = await LargeFileRun.measureAsync(TO_END, async () => {
      view.scrollTop = view.scrollHeight;
      await DomWait.untilAsync("the last line shows", () => TextRun.runsOf(host).some(t => t.text === "last line"));
    });
    const back: StepMeasure = await LargeFileRun.measureAsync(BACK, async () => {
      view.scrollTop = 0;
      await DomWait.untilAsync("the first line shows again", () => TextRun.runsOf(host).some(t => t.text === "line 0"));
    });
    const screens: readonly number[] = [open, end.milliseconds, back.milliseconds];

    expect(text.length).toBeGreaterThanOrEqual(MEBIBYTES * 1024 * 1024);
    expect(screens.map(t => t < limit), `Milliseconds to the first screen, the end and back, at a limit of ${limit}: ${screens.map(t => Math.round(t)).join(", ")}`).toEqual([true, true, true]);
    expect(StepBudget.overBudget([frames, end, back], factor), `Over budget at a limit factor of ${factor}`).toEqual([]);
  }, TIMEOUT);
});
