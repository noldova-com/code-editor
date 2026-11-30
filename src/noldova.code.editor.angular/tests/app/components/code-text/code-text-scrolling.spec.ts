/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ComponentFixture } from "@angular/core/testing";
import { TextDocument } from "@noldova/code.editor";
import { describe, expect, it, type MockInstance, onTestFinished, vi } from "vitest";
import { userEvent } from "vitest/browser";

import type { CodeTextComponent } from "../../../../src/app/components/code-text/code-text.component.ts";
import { CodeTextFixture } from "../../../fixtures/code-text.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { TextRun } from "../../../fixtures/text-run.fixture.ts";

const MOD: string = navigator.platform.startsWith("Mac") ? "Meta" : "Control";
const MARGIN_LINES: number = 10;
const SCREEN_BUDGET_MILLISECONDS: number = 100;
const TIMING_LIMIT_FACTOR: number = 2;

describe("CodeTextComponent with a height limit", () => {
  const lines: readonly string[] = Array.from({ length: 2000 }, (_, i) => `line ${i}`);

  const renderAsync = async (text: string): Promise<HTMLElement> => {
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render(text, null);
    const host: HTMLElement = fixture.nativeElement;
    host.style.setProperty("max-height", "10rem");
    await fixture.whenStable();
    await DomWait.untilAsync("the first line shows", () => TextRun.runsOf(host).some(t => t.text === "line 0"));

    return host;
  };

  const scroller = (host: HTMLElement): HTMLElement => host.querySelector<HTMLElement>(".nol-code-editor-scroller") ?? expect.unreachable("The text view has no scroller.");
  const input = (host: HTMLElement): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>("textarea") ?? expect.unreachable("The text view has no input.");

  it("fills the height its container gives it and keeps only the lines in view, and a margin, in the page, a row each from its top-left edge", async () => {
    const host: HTMLElement = await renderAsync(lines.join("\n"));
    const box: DOMRect = host.getBoundingClientRect();
    const lineHeight: number = Number.parseFloat(getComputedStyle(host).lineHeight);
    const runs: readonly TextRun[] = TextRun.runsOf(host);
    const first: TextRun = runs[0] ?? expect.unreachable("The text view shows no text.");

    expect(PageStyle.rem(box.height)).toBe(10);
    expect(runs.map(t => t.text)).toEqual(lines.slice(0, runs.length));
    expect(runs.length).toBeLessThanOrEqual(Math.ceil(box.height / lineHeight) + MARGIN_LINES);
    expect(runs.map(t => [Math.round(t.top - first.top), Math.round(t.left - box.left)])).toEqual(runs.map((_, i) => [Math.round(i * lineHeight), 0]));
    expect(Math.abs(first.top - box.top - (lineHeight - first.height) / 2)).toBeLessThanOrEqual(0.5);
  });

  it("shrinks to the height a flex column gives it, keeping only the lines in view", async () => {
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render(lines.join("\n"), null);
    const host: HTMLElement = fixture.nativeElement;
    const column: HTMLDivElement = document.createElement("div");
    column.style.setProperty("display", "flex");
    column.style.setProperty("flex-direction", "column");
    column.style.setProperty("height", "10rem");
    document.body.append(column);
    onTestFinished(() => column.remove());
    column.append(host);
    host.style.setProperty("flex", "1 1 auto");
    await fixture.whenStable();
    await DomWait.untilAsync("the first line shows", () => TextRun.runsOf(host).some(t => t.text === "line 0"));
    const lineHeight: number = Number.parseFloat(getComputedStyle(host).lineHeight);

    expect(PageStyle.rem(host.getBoundingClientRect().height)).toBe(10);
    expect(TextRun.runsOf(host).length).toBeLessThanOrEqual(Math.ceil(host.getBoundingClientRect().height / lineHeight) + MARGIN_LINES);
  });

  it("draws the lines a scroll reaches, to the end and back, and drops those it leaves", async () => {
    const host: HTMLElement = await renderAsync(lines.join("\n"));
    const view: HTMLElement = scroller(host);

    view.scrollTop = view.scrollHeight;
    await DomWait.untilAsync("the last line shows", () => TextRun.runsOf(host).some(t => t.text === "line 1999"));
    const end: readonly TextRun[] = TextRun.runsOf(host);
    const last: TextRun = end.at(-1) ?? expect.unreachable("The text view shows no text.");
    view.scrollTop = 0;
    await DomWait.untilAsync("the first line shows again", () => TextRun.runsOf(host).some(t => t.text === "line 0"));
    const back: readonly TextRun[] = TextRun.runsOf(host);

    expect([last.text, Math.round(last.top + last.height) <= Math.round(host.getBoundingClientRect().bottom), end.some(t => t.text === "line 0")]).toEqual(["line 1999", true, false]);
    expect(end.map(t => t.text)).toEqual(lines.slice(2000 - end.length));
    expect([back.map(t => t.text), back.some(t => t.text === "line 1999")]).toEqual([lines.slice(0, back.length), false]);
  });

  it("selects every line with the platform's select-all key, those out of view too, in the code view's selection color, with no focus outline, and copies them all", async () => {
    const host: HTMLElement = await renderAsync(lines.join("\n"));
    const editor: HTMLElement = host.querySelector<HTMLElement>("noldova-code-editor") ?? expect.unreachable("The text view has no code view.");
    input(host).focus();

    await userEvent.keyboard(`{${MOD}>}a{/${MOD}}`);
    await DomWait.untilAsync("the selection shows", () => host.querySelectorAll(".nol-code-editor-selection").length > 0);
    const data: DataTransfer = new DataTransfer();
    const copy: ClipboardEvent = new ClipboardEvent("copy", { clipboardData: data, cancelable: true });
    input(host).dispatchEvent(copy);

    expect([copy.defaultPrevented, data.getData("text/plain")]).toEqual([true, lines.join("\n")]);
    expect(host.querySelectorAll(".nol-code-editor-selection").length).toBeLessThanOrEqual(TextRun.runsOf(host).length);
    expect(getComputedStyle(editor).outlineStyle).toBe("none");
  });

  it("opens the code view's find bar with the platform's find key while it has the focus", async () => {
    const host: HTMLElement = await renderAsync(lines.join("\n"));
    input(host).focus();

    await userEvent.keyboard(`{${MOD}>}f{/${MOD}}`);

    await DomWait.untilAsync("the find bar opens", () => host.querySelector("noldova-find-bar") !== null);
  });

  it("drops one final line break of any kind, and only one", async () => {
    for (const [text, expected] of [["a\r\n", ["a"]], ["a\r", ["a"]], ["a\n\nb\n\n", ["a", "b"]]] as const) {
      const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render(text, null);
      await fixture.whenStable();
      const host: HTMLElement = fixture.nativeElement;
      const lineHeight: number = Number.parseFloat(getComputedStyle(host).lineHeight);
      await DomWait.untilAsync(`"${JSON.stringify(text)}" shows`, () => TextRun.runsOf(host).length === expected.length);

      expect([TextRun.runsOf(host).map(t => t.text), Math.round(host.getBoundingClientRect().height)]).toEqual([expected, Math.round((text.split(/\r\n|\r|\n/u).length - 1) * lineHeight)]);
      fixture.destroy();
    }
  });

  it("shows the first screen of a 64 MiB text, and the screen a scroll to its end and back reaches, each within the timing limit, reading only the lines in view", async () => {
    const rows: readonly string[] = Array.from({ length: Math.ceil(64 * 1024 * 1024 / 32) }, () => "const value = 0; let other = 1;");
    const text: string = ["line 0", ...rows, "last line"].join("\n");
    const limit: number = SCREEN_BUDGET_MILLISECONDS * TIMING_LIMIT_FACTOR;
    const reads: MockInstance<(line: number) => string> = vi.spyOn(TextDocument.prototype, "lineText");
    try {
      const opened: number = performance.now();
      const host: HTMLElement = await renderAsync(text);
      const open: number = performance.now() - opened;
      const openReads: number = reads.mock.calls.length;
      const view: HTMLElement = scroller(host);
      const ended: number = performance.now();
      view.scrollTop = view.scrollHeight;
      await DomWait.untilAsync("the last line shows", () => TextRun.runsOf(host).some(t => t.text === "last line"));
      const end: number = performance.now() - ended;
      const returned: number = performance.now();
      view.scrollTop = 0;
      await DomWait.untilAsync("the first line shows again", () => TextRun.runsOf(host).some(t => t.text === "line 0"));
      const back: number = performance.now() - returned;

      expect(text.length).toBeGreaterThanOrEqual(64 * 1024 * 1024);
      expect([open, end, back].map(t => t < limit), `Milliseconds to the first screen, the end and back: ${[open, end, back].map(t => Math.round(t)).join(", ")}`).toEqual([true, true, true]);
      expect([openReads > 0, reads.mock.calls.length < 1000], `Lines read: ${reads.mock.calls.length}`).toEqual([true, true]);
      expect(TextRun.runsOf(host).length).toBeLessThanOrEqual(Math.ceil(host.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(host).lineHeight)) + MARGIN_LINES);
    } finally {
      reads.mockRestore();
    }
  });
});
