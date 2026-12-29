/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ApplicationRef } from "@angular/core";
import type { ComponentFixture } from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";
import { CoreCommands, type IKeyBindingRule, KeyBindingRule, Required, TextDocument, TextEdit, TextPosition, TextRange, TextSelection, TokenTypeDefinition,
  type TokenTypeRegistry, UndoHistory } from "@noldova/code.editor";
import { TextMateTokenizer } from "@noldova/code.editor.textmate";
import { List } from "@noldova/context.collections";
import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";
import { describe, expect, it, type MockInstance, onTestFinished, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { CodeEditorComponent } from "../../../../src/app/components/code-editor/code-editor.component.ts";
import { CodeFold } from "../../../../src/app/models/folding/code-fold.ts";
import { CodeEditorRegistries } from "../../../../src/app/services/code-editor-registries.ts";
import { Resources } from "../../../../src/resources.ts";
import { ChainTokenizer } from "../../../fixtures/chain-tokenizer.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture.ts";
import { KeywordTokenizer } from "../../../fixtures/keyword-tokenizer.fixture.ts";
import { LineReads } from "../../../fixtures/line-reads.fixture.ts";
import { NextTask } from "../../../fixtures/next-task.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { StyleColor } from "../../../fixtures/style-color.fixture.ts";
import { RenderOptions } from "../../../fixtures/render-options.fixture.ts";
import { TypedTokenizer } from "../../../fixtures/typed-tokenizer.fixture.ts";

const MOD: string = navigator.platform.startsWith("Mac") ? "Meta" : "Control";
const TOP: string = navigator.platform.startsWith("Mac") ? "{Meta>}{ArrowUp}{/Meta}" : "{Control>}{Home}{/Control}";

describe("CodeEditorComponent", () => {
  it("renders only the lines in view of a 1,000,000-line document, in a scroll area as tall as every line, and the lines a scroll reaches", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(1_000_000));
    const lineHeight: number = view.lineBox(0).height;

    expect(PageStyle.rem(lineHeight)).toBe(1.125);
    expect(PageStyle.rem(view.one(".nol-code-editor-sizer").getBoundingClientRect().height)).toBe(1_125_000);
    expect(view.all(".nol-code-editor-line").length).toBeLessThan(40);
    view.scroller.scrollTop = 500_000 * lineHeight;
    view.scroller.dispatchEvent(new Event("scroll"));
    await view.stableAsync();

    expect(view.texts(".nol-code-editor-line")[0]).toBe("line 499990");
    expect(view.texts(".nol-code-editor-line-number")[10]).toBe("500001");
    const top: number = view.scroller.getBoundingClientRect().top;
    expect(PageStyle.rem(view.lineBox(10).top - top)).toBe(0);
    expect(PageStyle.rem((view.all(".nol-code-editor-line-number")[10]?.getBoundingClientRect().top ?? 0) - top)).toBe(0);
  });

  it("takes a keypress in the middle of a 1,000,000-line document and updates its view, reading only the lines in view", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(1_000_000));
    view.editor.scrollTo(500_000 * view.lineBox(0).height);
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(500_005, 0))]));
    await view.stableAsync();
    const reads: number[] = [];

    for (let press: number = 0; press < 20; press++)
      reads.push(LineReads.count(view.document, () => {
        view.input.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: "x", cancelable: true }));
        view.fixture.detectChanges();
        view.host.getBoundingClientRect();
      }));
    await view.stableAsync();

    expect(view.document.lineText(500_005)).toBe(`${"x".repeat(20)}line 500005`);
    expect(view.texts(".nol-code-editor-line")).toContain(`${"x".repeat(20)}line 500005`);
    expect(Math.min(...reads), `Lines read per keypress: ${reads.join(", ")}`).toBeGreaterThan(0);
    expect(Math.max(...reads), `Lines read per keypress: ${reads.join(", ")}`).toBeLessThan(1000);
  });

  it("opens a 1,000,000-line document in slices of under a million characters and shows it, reading only the lines in view", async () => {
    const text: string = `line 0${"\nconst value = 0;".repeat(999_999)}`;
    let pauses: number = 0;

    const opened: TextDocument = await TextDocument.fromTextAsync(text, () => {
      pauses++;

      return new Promise<void>(resolve => setTimeout(resolve));
    });
    const reads: MockInstance<(line: number) => string> = vi.spyOn(opened, "lineText");
    const view: EditorFixture = await EditorFixture.renderDocumentAsync(opened);
    await EditorFixture.nextFrameAsync();
    const shown: number = reads.mock.calls.length;
    reads.mockRestore();

    expect(view.texts(".nol-code-editor-line")[0]).toBe("line 0");
    expect(opened.lineCount).toBe(1_000_000);
    expect(pauses).toBeGreaterThan(text.length / 1_000_000);
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(1000);
  });

  it("jumps to line 500,000 of a highlighted 1,000,000-line document, coloring the lines in view at once, reading only the lines in view", async () => {
    using tokenizer = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), createJavaScriptRegexEngine());
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.code(1_000_000, "let first = 0;"), new RenderOptions(tokenizer));
    const lineHeight: number = view.lineBox(0).height;
    await EditorFixture.nextFrameAsync();
    let numbers: readonly string[] = [];
    let kinds: readonly string[] = [];

    const read: number = LineReads.count(view.document, () => {
      view.scroller.scrollTop = 500_000 * lineHeight;
      view.scroller.dispatchEvent(new Event("scroll"));
      view.fixture.detectChanges();
      numbers = view.texts(".nol-code-editor-line-number");
      kinds = EditorFixture.kindsAt(view, 10);
    });
    await view.stableAsync();

    expect(numbers[10]).toBe("500001");
    expect(kinds).toContain("nol-code-editor-token-keyword");
    expect(read).toBeGreaterThan(0);
    expect(read).toBeLessThan(1000);
    view.fixture.destroy();
  });

  it("colors a line past the tokenized ones provisionally, then settles its colors once the background tokenizing reaches it", async () => {
    using tokenizer = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), createJavaScriptRegexEngine());
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.code(20_000, "/*"), new RenderOptions(tokenizer));

    view.scroller.scrollTop = 10_000 * view.lineBox(0).height;
    view.scroller.dispatchEvent(new Event("scroll"));
    await view.stableAsync();
    expect(view.texts(".nol-code-editor-line-number")[10]).toBe("10001");
    expect(EditorFixture.kindsAt(view, 10)).toContain("nol-code-editor-token-keyword");

    await DomWait.untilAsync("line 10 is tokenized as a comment", () => EditorFixture.kindsAt(view, 10).join() === "nol-code-editor-token-comment");
    expect(EditorFixture.kindsAt(view, 10)).toEqual(["nol-code-editor-token-comment"]);
    view.fixture.destroy();
  });

  it("highlights in the background only to a margin past the last line in view, and goes on past it only as the view moves down", async () => {
    const tokenizer: ChainTokenizer = new ChainTokenizer();
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(20_000), new RenderOptions(tokenizer));
    const ends: number[] = [];
    const reached: number[] = [];

    for (const line of [0, 5_000, 2_000]) {
      await view.scrollToAsync(line * view.lineBox(0).height);
      const end: number = Math.max(...ends, Number(view.texts(".nol-code-editor-line-number").at(-1)) + Resources.highlightAheadLines);
      await tokenizer.reachedAsync(end);
      for (let turn: number = 0; turn < 10; turn++)
        await NextTask.waitAsync();
      ends.push(end);
      reached.push(tokenizer.reached);
    }

    expect(reached).toEqual(ends);
    expect(ends[1]).toBeGreaterThan(5_000 + Resources.highlightAheadLines);
    expect(ends[2]).toBe(ends[1]);
    view.fixture.destroy();
  });

  it("scrolls a 1,000,000-line document frame by frame, once open, rendering the lines each frame reaches, reading only the lines in view", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(1_000_000));
    const lineHeight: number = view.lineBox(0).height;
    await EditorFixture.nextFrameAsync();
    const reached: string[] = [];
    const reads: number[] = [];

    for (let frame: number = 1; frame <= 60; frame++) {
      reads.push(LineReads.count(view.document, () => {
        view.scroller.scrollTop = frame * 16_000 * lineHeight;
        view.scroller.dispatchEvent(new Event("scroll"));
        view.fixture.detectChanges();
        reached.push(view.texts(".nol-code-editor-line-number")[10] ?? "");
      }));
      await EditorFixture.nextFrameAsync();
      await view.stableAsync();
    }

    expect(reached).toEqual(Array.from({ length: 60 }, (_, i) => String((i + 1) * 16_000 + 1)));
    expect(Math.min(...reads), `Lines read per frame: ${reads.join(", ")}`).toBeGreaterThan(0);
    expect(Math.max(...reads), `Lines read per frame: ${reads.join(", ")}`).toBeLessThan(1000);
  });

  it("measures its font again when its line height or font size changes once it shows, so the caret and the text's height follow", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("abc\nd\ne");
    view.editor.focus();
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 2))]));
    await view.stableAsync();
    const before: number = view.columnLeft(0, 2) - view.columnLeft(0, 0);

    view.host.style.setProperty("--nol-code-editor-line-height", "2rem");
    view.host.style.setProperty("--nol-code-editor-font-size", "1.5rem");
    await DomWait.untilAsync("the text grows to three rows of 2rem", () => PageStyle.rem(Number.parseFloat(view.one(".nol-code-editor-sizer").style.height)) === 6);

    const caret: DOMRect = view.one(".nol-code-editor-caret").getBoundingClientRect();
    expect([PageStyle.rem(caret.top - view.lineBox(0).top), PageStyle.rem(caret.height), PageStyle.rem(view.lineBox(2).top - view.lineBox(0).top)]).toEqual([0, 2, 4]);
    expect(caret.left - view.lineBox(0).left).toBeCloseTo(view.columnLeft(0, 2) - view.lineBox(0).left, 1);
    expect(view.columnLeft(0, 2) - view.columnLeft(0, 0)).toBeGreaterThan(before);
  });

  it("scrolls sideways to where it is told, as far as the range its owner gives past short lines and on once that grows, and tells its owner of a scroll it didn't take that way", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("abc\nd\ne");
    const told: number[] = [];
    view.editor.sidewaysScroll.subscribe(t => told.push(t));
    const reached: () => readonly number[] = (): readonly number[] => [view.scroller.scrollLeft, view.scroller.scrollWidth - view.scroller.clientWidth];
    const narrow: readonly number[] = reached();

    view.fixture.componentRef.setInput("sidewaysRange", 200);
    await view.stableAsync();
    view.editor.scrollSidewaysTo(300);
    const bounded: readonly number[] = reached();
    view.fixture.componentRef.setInput("sidewaysRange", 400);
    await view.stableAsync();
    const grown: readonly number[] = reached();
    const scrolled: Promise<Event> = new Promise<Event>(resolve => view.scroller.addEventListener("scroll", resolve, { once: true }));
    view.scroller.scrollLeft = 120;
    await scrolled;
    view.fixture.componentRef.setInput("sidewaysRange", 500);
    await view.stableAsync();
    const kept: readonly number[] = reached();
    view.editor.scrollSidewaysTo(-5);

    expect([narrow, bounded, grown, kept, view.scroller.scrollLeft, told]).toEqual([[0, 0], [200, 200], [300, 400], [120, 500], 0, [120]]);
  });

  it("scrolls sideways below 0 where it reads from right to left, and on once its range grows", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("abc\nd\ne");
    view.host.dir = "rtl";
    view.fixture.componentRef.setInput("sidewaysRange", 200);
    await view.stableAsync();
    view.editor.scrollSidewaysTo(-300);
    const bounded: number = view.scroller.scrollLeft;
    view.fixture.componentRef.setInput("sidewaysRange", 400);
    await view.stableAsync();
    const grown: number = view.scroller.scrollLeft;
    view.editor.scrollSidewaysTo(5);

    expect([bounded, grown, view.scroller.scrollLeft]).toEqual([-200, -300, 0]);
  });

  it.each([["ltr", 150], ["ltr", 50], ["rtl", -150], ["rtl", -50]])("keeps a scroll of its own that a wider range is laid out before the event of, and tells its owner once (%s, %i)", async (direction, own) => {
    const view: EditorFixture = await EditorFixture.renderAsync("abc\nd\ne");
    view.host.dir = direction;
    view.fixture.componentRef.setInput("sidewaysRange", 200);
    await view.stableAsync();
    const told: number[] = [];
    view.editor.sidewaysScroll.subscribe(t => told.push(t));
    const followed: Promise<Event> = new Promise<Event>(resolve => view.scroller.addEventListener("scroll", resolve, { once: true }));
    view.editor.scrollSidewaysTo(Math.sign(own) * 100);
    await followed;

    const scrolled: Promise<Event> = new Promise<Event>(resolve => view.scroller.addEventListener("scroll", resolve, { once: true }));
    view.scroller.scrollLeft = own;
    view.fixture.componentRef.setInput("sidewaysRange", 400);
    view.fixture.detectChanges();
    const laidOut: number = view.scroller.scrollLeft;
    await scrolled;
    await view.stableAsync();

    expect([laidOut, view.scroller.scrollLeft, told]).toEqual([own, own, [own]]);
  });

  it.each([["ltr", 300], ["rtl", -300]])("goes back to where it was told once a range that shrank grows again, and tells its owner of neither (%s, %i)", async (direction, told) => {
    const view: EditorFixture = await EditorFixture.renderAsync("abc\nd\ne");
    view.host.dir = direction;
    view.fixture.componentRef.setInput("sidewaysRange", 400);
    await view.stableAsync();
    const reported: number[] = [];
    view.editor.sidewaysScroll.subscribe(t => reported.push(t));
    const nextScroll: () => Promise<Event> = () => new Promise<Event>(resolve => view.scroller.addEventListener("scroll", resolve, { once: true }));
    const followed: Promise<Event> = nextScroll();
    view.editor.scrollSidewaysTo(told);
    await followed;

    const shrunk: Promise<Event> = nextScroll();
    view.fixture.componentRef.setInput("sidewaysRange", 200);
    await shrunk;
    await view.stableAsync();
    const bounded: number = view.scroller.scrollLeft;
    const grown: Promise<Event> = nextScroll();
    view.fixture.componentRef.setInput("sidewaysRange", 400);
    await grown;
    await view.stableAsync();

    expect([Math.abs(bounded), view.scroller.scrollLeft, reported]).toEqual([200, told, []]);
  });

  it.each([["ltr", "plain"], ["rtl", "plain"], ["ltr", "colored"], ["rtl", "colored"]])("says how far its own lines reach past its width, whatever range its owner gives, and 0 once they fit (%s, %s)", async (direction, look) => {
    document.documentElement.dir = direction;
    onTestFinished(() => document.documentElement.removeAttribute("dir"));
    const view: EditorFixture = await EditorFixture.renderAsync(`abc\n    const ${"d".repeat(200)}\n`, new RenderOptions(look === "colored" ? new KeywordTokenizer() : null));
    const reach: number = view.scroller.scrollWidth - view.scroller.clientWidth;

    const own: number = view.editor.ownSidewaysRange();
    view.fixture.componentRef.setInput("sidewaysRange", 5000);
    await view.stableAsync();
    const widened: number = view.editor.ownSidewaysRange();
    view.fixture.nativeElement.style.width = "300rem";
    await vi.waitFor(() => expect(view.editor.ownSidewaysRange()).toBe(0));

    expect(reach).toBeGreaterThan(0);
    expect(Math.abs(own - reach)).toBeLessThanOrEqual(1);
    expect(widened).toBe(own);
  });

  it("keeps its lines and its font's measure while hidden, and draws the same lines once shown again", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("abc\nd\ne");
    const probe: HTMLElement = view.one(".nol-code-editor-probe");
    const hidden: Promise<void> = new Promise<void>(resolve => {
      const observer: ResizeObserver = new ResizeObserver(() => {
        if (probe.getBoundingClientRect().height === 0) {
          observer.disconnect();
          resolve();
        }
      });
      observer.observe(probe);
    });

    view.host.style.display = "none";
    await hidden;
    await view.stableAsync();
    const whileHidden: readonly string[] = view.texts(".nol-code-editor-line");
    view.host.style.display = "";
    await view.stableAsync();

    const rowHeight: number = probe.getBoundingClientRect().height;
    expect([whileHidden, view.texts(".nol-code-editor-line"), rowHeight > 0]).toEqual([["abc", "d", "e"], ["abc", "d", "e"], true]);
    expect(view.lineBox(1).top - view.lineBox(0).top).toBeCloseTo(rowHeight, 1);
  });

  it("finds a match far past the caret in background slices rather than at once, and drops the jump to it when the caret moves before the search gets there", async () => {
    const lines: number = 1_000_000;
    const view: EditorFixture = await EditorFixture.renderAsync(`${EditorFixture.lines(lines)}\nneedle needle`);
    view.editor.focus();
    await userEvent.keyboard(`{${MOD}>}f{/${MOD}}`);
    const field: HTMLInputElement = Required.value(view.host.querySelector<HTMLInputElement>(".nol-find-bar-field"));
    const searched: MockInstance<(line: number) => string> = vi.spyOn(TextDocument.prototype, "lineText");

    field.value = "needle";
    field.dispatchEvent(new Event("input"));
    const atOnce: number = searched.mock.calls.length;
    searched.mockRestore();
    await DomWait.untilAsync("the caret reaches the match", () => view.carets().join() === `${lines}:0>${lines}:6`, 60_000);
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(5, 0))]));
    await view.stableAsync();
    field.value = "edle n";
    field.dispatchEvent(new Event("input"));
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(7, 0))]));
    await DomWait.untilAsync("the search for the new query ends, its match not selected", () => view.one(".nol-find-bar-status").textContent.trim() === "? of 1", 60_000);
    await view.stableAsync();

    expect(atOnce, `Lines searched while the query changed: ${atOnce}`).toBeLessThan(lines / 10);
    expect(view.carets()).toEqual(["7:0>7:0"]);
    view.fixture.destroy();
  });

  describe("on a 2,000,000-line document, taller than the browser's largest element", () => {
    const limit: number = 30_000_000;
    const lines: number = 2_000_000;

    it("holds its scrolled height at the limit and scrolls to its last line, with the scroll position in the document's own pixels", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = view.lineBox(0).height;
      const tops: number[] = [];
      view.editor.scrollChange.subscribe(t => tops.push(t));

      await view.scrollToAsync(view.scroller.scrollHeight);

      const last: DOMRect = view.lineBox(view.drawnIndexOf(lines - 1));
      const scroller: DOMRect = view.scroller.getBoundingClientRect();
      expect([view.scroller.scrollHeight <= limit, view.scroller.scrollHeight > limit - lineHeight]).toEqual([true, true]);
      expect(PageStyle.rem(last.bottom - (scroller.top + view.scroller.clientHeight))).toBeCloseTo(0, 2);
      expect(tops.at(-1)).toBeCloseTo(lines * lineHeight - view.scroller.clientHeight, 0);
    });

    it("scrolls to its last line in a view of an odd height, whose end the browser's 2-pixel scroll steps pass by a pixel", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = view.lineBox(0).height;
      const tops: number[] = [];
      view.editor.scrollChange.subscribe(t => tops.push(t));
      const even: number = view.scroller.clientHeight;
      view.host.style.height = "calc(15rem + 1px)";
      await DomWait.untilAsync("the view grows by a pixel", () => view.scroller.clientHeight === even + 1);
      await view.stableAsync();

      await view.scrollToAsync(view.scroller.scrollHeight);

      const last: DOMRect = view.lineBox(view.drawnIndexOf(lines - 1));
      const scroller: DOMRect = view.scroller.getBoundingClientRect();
      const gap: number = last.bottom - (scroller.top + view.scroller.clientHeight);
      expect(tops.at(-1), `scrollTop ${view.scroller.scrollTop} of ${view.scroller.scrollHeight - view.scroller.clientHeight}`).toBeCloseTo(lines * lineHeight - view.scroller.clientHeight, 3);
      expect(Math.abs(gap), `last line ${gap} px past the view`).toBeLessThanOrEqual(1);
    });

    it("takes a scroll up from its end in a view of an odd height, whose end the browser reports a pixel past its largest position", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = view.lineBox(0).height;
      const even: number = view.scroller.clientHeight;
      view.host.style.height = "calc(15rem + 1px)";
      await DomWait.untilAsync("the view grows by a pixel", () => view.scroller.clientHeight === even + 1);
      await view.stableAsync();
      await view.scrollToAsync(view.scroller.scrollHeight);
      const end: number = view.scroller.scrollTop;

      await view.scrollToAsync(end - 100 * lineHeight);

      expect([end - (view.scroller.scrollHeight - view.scroller.clientHeight), view.scroller.scrollTop < end - 90 * lineHeight, view.texts(".nol-code-editor-line").includes(`line ${lines - 1}`)]).toEqual([1, true, false]);
    });

    it("keeps its line at the top when its view grows, and then moves by a scroll's mapped amount", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = view.lineBox(0).height;
      view.editor.scrollTo(1_000_000 * lineHeight);
      await view.stableAsync();
      const short: number = view.scroller.clientHeight;
      view.host.style.height = "25rem";
      await DomWait.untilAsync("the view grows", () => view.scroller.clientHeight > short);
      const ratio: number = (lines * lineHeight - view.scroller.clientHeight) / (view.scroller.scrollHeight - view.scroller.clientHeight);
      await DomWait.untilAsync("the scroll position follows the new ratio, within the browser's 2-pixel scroll step", () => Math.abs(view.scroller.scrollTop - 1_000_000 * lineHeight / ratio) < 2);
      await view.stableAsync();
      const top: number = view.scroller.getBoundingClientRect().top;
      const atTop: number = view.lineBox(view.drawnIndexOf(1_000_000)).top - top;
      const before: number = view.lineBox(view.drawnIndexOf(1_000_005)).top;
      const from: number = view.scroller.scrollTop;

      await view.scrollToAsync(from + 20);

      const moved: number = before - view.lineBox(view.drawnIndexOf(1_000_005)).top;
      expect(PageStyle.rem(atTop)).toBeCloseTo(0, 2);
      expect(Math.abs(moved - (view.scroller.scrollTop - from) * ratio), `moved ${moved} for a scroll of ${view.scroller.scrollTop - from} at ${ratio}`).toBeLessThan(2);
    });

    it("leaves the scroll position alone on an edit that keeps the ratio, on lines added under the limit or a word typed above it", async () => {
      const small: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(1000));
      await small.scrollToAsync(5000);
      const smallWrites: readonly number[] = small.scrollTopWrites();
      small.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(999, 8, 999, 8), "\nline 1000\nline 1001")]));
      await small.stableAsync();
      const tall: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = tall.lineBox(0).height;
      tall.editor.scrollTo(1_000_000 * lineHeight);
      await tall.stableAsync();
      const tallWrites: readonly number[] = tall.scrollTopWrites();
      tall.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(1_000_002, 0, 1_000_002, 0), "word ")]));
      await tall.stableAsync();

      expect([small.document.lineCount, smallWrites, tallWrites, tall.texts(".nol-code-editor-line").includes("word line 1000002")]).toEqual([1002, [], [], true]);
    });

    it("keeps its line at the top when an edit changes the ratio, moving the scroll position to match", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = view.lineBox(0).height;
      view.editor.scrollTo(1_000_000 * lineHeight);
      await view.stableAsync();
      const writes: readonly number[] = view.scrollTopWrites();
      const from: number = view.scroller.scrollTop;

      view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(lines - 1, 0, lines - 1, 0), `${EditorFixture.lines(100_000)}\n`)]));
      await view.stableAsync();

      const top: number = view.scroller.getBoundingClientRect().top;
      expect([writes.length > 0, view.scroller.scrollTop < from]).toEqual([true, true]);
      expect(PageStyle.rem(view.lineBox(view.drawnIndexOf(1_000_000)).top - top)).toBeCloseTo(0, 2);
    });

    it("keeps a scroll to the end that the browser has not reported yet when an edit in the same frame changes the ratio", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      let reported: number = 0;
      view.scroller.addEventListener("scroll", () => reported++);
      view.scroller.scrollTop = view.scroller.scrollHeight;
      const end: number = view.scroller.scrollTop;

      view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(0, 0, 0, 0), `${EditorFixture.lines(100_000)}\n`)]));
      TestBed.inject(ApplicationRef).tick();
      const reportedAtRender: number = reported;
      await view.stableAsync();

      expect([reportedAtRender, end > 0, Math.abs(view.scroller.scrollTop - end) <= 2, view.texts(".nol-code-editor-line").includes(`line ${lines - 1}`)]).toEqual([0, true, true, true]);
    });

    it("keeps its line at the top when its view grows near the end, where the browser can lower the scroll position to its new largest", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = view.lineBox(0).height;
      const short: number = view.scroller.clientHeight;
      view.host.style.height = "45rem";
      await DomWait.untilAsync("the view grows", () => view.scroller.clientHeight > short);
      const growth: number = view.scroller.clientHeight - short;
      view.host.style.height = "15rem";
      await DomWait.untilAsync("the view shrinks back", () => view.scroller.clientHeight === short);
      await view.stableAsync();
      const largest: number = view.scroller.scrollHeight - short;
      const before: number = (lines * lineHeight - short) / largest;
      const kept: number = Math.floor((largest - growth * 0.9) * before / lineHeight);
      view.editor.scrollTo(kept * lineHeight);
      await view.stableAsync();
      const stored: number = view.scroller.scrollTop;

      view.host.style.height = "45rem";
      await DomWait.untilAsync("the scroll position moves with the new ratio", () => view.scroller.clientHeight > short && view.scroller.scrollTop !== stored);
      await DomWait.untilAsync("the kept line is back at the top", () => view.texts(".nol-code-editor-line").includes(`line ${kept}`)
        && Math.abs(view.lineBox(view.drawnIndexOf(kept)).top - view.scroller.getBoundingClientRect().top) < 0.5);
      await view.stableAsync();

      const top: number = view.scroller.getBoundingClientRect().top;
      expect(getComputedStyle(view.scroller).overflowAnchor).toBe("none");
      expect(PageStyle.rem(view.lineBox(view.drawnIndexOf(kept)).top - top), `kept ${kept} at ${kept * lineHeight}, line ${lineHeight}, stored ${stored}, now ${view.scroller.scrollTop} of ${view.scroller.scrollHeight} by ${view.scroller.clientHeight}, growth ${growth}, ratio ${before}`).toBeCloseTo(0, 2);
    });

    it("takes a scroll up made in the same task as its view grows at the end, where the browser lowers its largest scroll position", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = view.lineBox(0).height;
      await view.scrollToAsync(view.scroller.scrollHeight);
      const short: number = view.scroller.clientHeight;
      const before: number = (lines * lineHeight - short) / (view.scroller.scrollHeight - short);
      const end: number = view.scroller.scrollTop;

      view.host.style.height = "45rem";
      view.scroller.scrollTop = end - 40_000;
      const target: number = view.scroller.scrollTop;
      view.scroller.dispatchEvent(new Event("scroll"));
      await view.stableAsync();

      const expected: number = Math.round(target * before / lineHeight);
      await DomWait.untilAsync("the scrolled-to line shows", () => view.texts(".nol-code-editor-line").includes(`line ${expected}`));
      const top: number = view.scroller.getBoundingClientRect().top;
      expect([view.scroller.clientHeight > short, target < end - 39_000]).toEqual([true, true]);
      expect(Math.abs(view.lineBox(view.drawnIndexOf(expected)).top - top), `line ${expected} from the top`).toBeLessThan(10 * lineHeight);
    });

    it("keeps its line at the top when an edit changes the ratio after the browser moved the scroll position by no more than its 2-pixel step", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = view.lineBox(0).height;
      view.editor.scrollTo(1_000_000 * lineHeight);
      await view.stableAsync();
      let reported: number = 0;
      view.scroller.addEventListener("scroll", () => reported++);
      const from: number = view.scroller.scrollTop;
      view.scroller.scrollTop = from + 2;
      const stepped: number = view.scroller.scrollTop;

      view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(lines - 1, 0, lines - 1, 0), `${EditorFixture.lines(100_000)}\n`)]));
      TestBed.inject(ApplicationRef).tick();
      const reportedAtRender: number = reported;
      await view.stableAsync();

      const top: number = view.scroller.getBoundingClientRect().top;
      expect([reportedAtRender, stepped - from]).toEqual([0, 2]);
      expect(PageStyle.rem(view.lineBox(view.drawnIndexOf(1_000_000)).top - top)).toBeCloseTo(0, 2);
    });

    it("writes no scroll position when its view is hidden and the browser reports the scroll reset to 0", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(1000));
      await view.scrollToAsync(5000);
      const writes: readonly number[] = view.scrollTopWrites();

      view.host.style.display = "none";
      view.scroller.dispatchEvent(new Event("scroll"));
      await view.stableAsync();

      expect([view.scroller.clientHeight, writes]).toEqual([0, []]);
    });

    it("keeps its top when a fold takes it under the limit, and then moves by a scroll's own amount", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = view.lineBox(0).height;
      view.editor.scrollTo(1_200_000 * lineHeight);
      await view.stableAsync();
      view.fixture.componentRef.setInput("folds", new List<CodeFold>([new CodeFold(10, 500_000, true)]));
      await view.stableAsync();
      const top: number = view.scroller.getBoundingClientRect().top;
      const atTop: number = view.lineBox(view.drawnIndexOf(1_699_999)).top - top;
      const before: number = view.lineBox(view.drawnIndexOf(1_700_004)).top;
      const from: number = view.scroller.scrollTop;

      await view.scrollToAsync(from + 20);

      const moved: number = before - view.lineBox(view.drawnIndexOf(1_700_004)).top;
      expect([view.scroller.scrollHeight, PageStyle.rem(atTop)]).toEqual([1_500_001 * lineHeight, 0]);
      expect(Math.abs(moved - (view.scroller.scrollTop - from)), `moved ${moved} for a scroll of ${view.scroller.scrollTop - from}`).toBeLessThan(2);
    });

    it("scrolls to a line by its place in the document, putting it at the top, and reveals a caret placed far from the view", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = view.lineBox(0).height;

      view.editor.scrollTo(1_500_000 * lineHeight);
      await view.stableAsync();
      const top: number = view.scroller.getBoundingClientRect().top;
      expect(PageStyle.rem(view.lineBox(view.drawnIndexOf(1_500_000)).top - top)).toBeCloseTo(0, 2);
      expect(view.scroller.scrollTop / (view.scroller.scrollHeight - view.scroller.clientHeight)).toBeCloseTo(1_500_000 * lineHeight / (lines * lineHeight - view.scroller.clientHeight), 3);

      view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(1_900_000, 2))]));
      await view.stableAsync();
      const caret: DOMRect = view.one(".nol-code-editor-caret").getBoundingClientRect();
      expect(PageStyle.rem(caret.top - view.lineBox(view.drawnIndexOf(1_900_000)).top)).toBeCloseTo(0, 2);
      expect([caret.top >= top, caret.bottom <= top + view.scroller.clientHeight + 0.5], `caret ${caret.top}-${caret.bottom}, view ${top}+${view.scroller.clientHeight}, scrollTop ${view.scroller.scrollTop}, line box ${view.lineBox(view.drawnIndexOf(1_900_000)).top}`).toEqual([true, true]);
    });

    it("selects from a click near its start to a shift-click far into it, drawing the selection on the rows in view, and places the caret on the row a click hits", async () => {
      const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(lines));
      const lineHeight: number = view.lineBox(0).height;
      view.editor.focus();

      view.click(5, 2);
      await view.stableAsync();
      view.editor.scrollTo(1_800_000 * lineHeight);
      await view.stableAsync();
      view.click(1_800_009, 4, true);
      await view.stableAsync();
      const selected: readonly string[] = view.carets();
      const drawn: readonly string[] = view.texts(".nol-code-editor-line");
      const tops: readonly number[] = view.all(".nol-code-editor-line").map(t => Math.round(t.getBoundingClientRect().top));
      const shapes: readonly DOMRect[] = view.all(".nol-code-editor-selection").map(t => t.getBoundingClientRect());
      view.click(1_800_005, 3);
      await view.stableAsync();

      expect([selected, view.carets()]).toEqual([["5:2>1800009:4"], ["1800005:3>1800005:3"]]);
      expect(shapes.map(t => Math.round(t.top))).toEqual(tops.slice(0, drawn.indexOf("line 1800009") + 1));
      expect(PageStyle.rem((shapes.at(-1)?.right ?? 0) - view.columnLeft(drawn.indexOf("line 1800009"), 4))).toBeCloseTo(0, 2);

      view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(1_800_007, 0), new TextPosition(1_800_007, 12))]));
      await userEvent.keyboard(`{${MOD}>}f{/${MOD}}`);
      await DomWait.untilAsync("the match is highlighted", () => view.all(".nol-code-editor-match-current").length > 0);
      expect(Math.round(view.one(".nol-code-editor-match-current").getBoundingClientRect().top)).toBe(Math.round(view.lineBox(view.drawnIndexOf(1_800_007)).top));
    });
  });

  it("lines up each line's number, text and caret, and keeps the numbers in place when the text scrolls sideways", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(`a\tb\n${"x".repeat(200)}\n\nend`);
    view.editor.focus();
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 2))]));
    await view.stableAsync();

    const numbers: readonly HTMLElement[] = view.all(".nol-code-editor-line-number");
    const rows: readonly HTMLElement[] = view.all(".nol-code-editor-line");
    expect(numbers.map(t => PageStyle.rem(t.getBoundingClientRect().top))).toEqual(rows.map(t => PageStyle.rem(t.getBoundingClientRect().top)));
    expect(PageStyle.rem(numbers[0]?.getBoundingClientRect().right ?? 0)).toBeLessThan(PageStyle.rem(view.columnLeft(0, 0)));
    const caret: DOMRect = view.one(".nol-code-editor-caret").getBoundingClientRect();
    expect(PageStyle.rem(caret.left)).toBeCloseTo(PageStyle.rem(view.columnLeft(0, 2)), 2);
    expect(PageStyle.rem(caret.top)).toBe(PageStyle.rem(view.lineBox(0).top));
    expect(PageStyle.rem(caret.height)).toBe(1.125);
    expect(getComputedStyle(view.host).outlineStyle).toBe("none");
    const gutter: number = view.one(".nol-code-editor-gutter").getBoundingClientRect().left;

    await userEvent.keyboard("{ArrowDown}{End}");
    await view.stableAsync();

    expect(view.scroller.scrollLeft).toBeGreaterThan(0);
    expect(PageStyle.rem(view.one(".nol-code-editor-gutter").getBoundingClientRect().left)).toBe(PageStyle.rem(gutter));
    expect(view.one(".nol-code-editor-caret").getBoundingClientRect().right).toBeLessThanOrEqual(view.scroller.getBoundingClientRect().right);
    await userEvent.keyboard("{Home}");
    await view.stableAsync();
    expect(view.scroller.scrollLeft).toBe(0);
    view.input.blur();
    await view.stableAsync();
    expect(getComputedStyle(view.one(".nol-code-editor-caret")).visibility).toBe("hidden");
    expect(getComputedStyle(view.host).outlineStyle).toBe("none");
  });

  it("draws no outline when focused, and a solid one when the system forces its colors", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("abc");
    view.editor.focus();
    await view.stableAsync();
    const plain: string = getComputedStyle(view.host).outlineStyle;
    await EmulatedMediaFixture.emulateAsync("forced-colors", "active");
    try {
      await DomWait.untilAsync("the system forces its colors", () => matchMedia("(forced-colors: active)").matches);

      expect([plain, getComputedStyle(view.host).outlineStyle]).toEqual(["none", "solid"]);
    } finally {
      await EmulatedMediaFixture.resetAsync();
    }
  });

  it("blinks its caret every 500 ms while focused, keeps it solid for 500 ms after a key moves it, and stops blinking when it loses focus", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("abc\ndef");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      view.editor.focus();
      await view.stableAsync();
      const blinking: readonly boolean[] = [await view.caretShownAfterAsync(0), await view.caretShownAfterAsync(499), await view.caretShownAfterAsync(1), await view.caretShownAfterAsync(500), await view.caretShownAfterAsync(200)];
      view.input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", code: "ArrowRight", bubbles: true, cancelable: true }));
      await view.stableAsync();
      const moved: readonly boolean[] = [await view.caretShownAfterAsync(0), await view.caretShownAfterAsync(400), await view.caretShownAfterAsync(100)];
      view.input.blur();
      await view.stableAsync();
      const blurred: string[] = [];
      for (let step: number = 0; step < 6; step++)
        blurred.push(await view.caretStateAfterAsync(250));

      expect([blinking, moved, view.carets()]).toEqual([[true, true, false, true, true], [true, true, false], ["0:1>0:1"]]);
      expect([blurred, vi.getTimerCount()]).toEqual([Array.from({ length: 6 }, () => "hidden on"), 0]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves no blink timer behind when it is destroyed mid-blink", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("abc");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      view.editor.focus();
      await view.stableAsync();
      const hidden: boolean = await view.caretShownAfterAsync(750);
      const pending: number = vi.getTimerCount();
      view.fixture.destroy();
      vi.advanceTimersByTime(1000);

      expect([hidden, pending, vi.getTimerCount()]).toEqual([false, 1, 0]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps its caret solid when the system asks for reduced motion", async () => {
    await EmulatedMediaFixture.emulateAsync("prefers-reduced-motion", "reduce");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const view: EditorFixture = await EditorFixture.renderAsync("abc");
      view.editor.focus();
      await view.stableAsync();

      expect([await view.caretShownAfterAsync(500), await view.caretShownAfterAsync(500), await view.caretShownAfterAsync(1000)]).toEqual([true, true, true]);
    } finally {
      vi.useRealTimers();
      await EmulatedMediaFixture.resetAsync();
    }
  });

  it("colors each token with the kit's code token color, on the kit's code background, and leaves the rest of the line plain", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("const a = 1;\nlet b", new RenderOptions(new KeywordTokenizer()));

    expect(view.texts(".nol-code-editor-token-keyword")).toEqual(["const"]);
    expect(view.texts(".nol-code-editor-plain")).toEqual([" a = 1;", "let b"]);
    expect(getComputedStyle(view.one(".nol-code-editor-token-keyword")).color).toBe(PageStyle.styleOf(StyleColor.Text, "--nol-code-keyword", view.host));
    expect(getComputedStyle(view.host).backgroundColor).toBe(PageStyle.styleOf(StyleColor.Text, "--nol-code", view.host));
  });

  it("styles its tokens by the app's token types, a type the app lacks plain, with one generated style element for every editor", async () => {
    const tokenTypes: TokenTypeRegistry = TestBed.inject(CodeEditorRegistries).registries.tokenTypes;
    tokenTypes.registerType(new TokenTypeDefinition("keyword.declaration", undefined, "keyword"));
    const view: EditorFixture = await EditorFixture.renderAsync("ab", new RenderOptions(new TypedTokenizer(["keyword.declaration", "made.up"])));
    await EditorFixture.renderAsync("ab", new RenderOptions(new TypedTokenizer(["keyword.declaration"])));
    const sheets: readonly Element[] = [...document.head.querySelectorAll("style[data-nol-code-tokens='nol-code-editor-token-']")];

    expect([view.texts(".nol-code-editor-token-keyword-declaration"), view.texts(".nol-code-editor-plain")]).toEqual([["a"], ["b"]]);
    expect(getComputedStyle(view.one(".nol-code-editor-token-keyword-declaration")).color).toBe(PageStyle.styleOf(StyleColor.Text, "--nol-code-keyword", view.host));
    expect(sheets.length).toBe(1);
  });

  it("tells its owner the selections an edit from outside moved, apart from its own edits, each of which it tells once with its final selection", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("one\ntwo");
    const follows: string[] = [];
    view.editor.selectionsFollow.subscribe(t => follows.push(t.select(u => `${u.head.line}:${u.head.column}`).toArray().join()));
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(1, 0))]));

    view.input.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: "x", cancelable: true }));
    expect([view.changes.length, view.carets(), follows]).toEqual([2, ["1:1>1:1"], []]);
    view.history.undo();
    expect([view.changes.length, view.document.text(), follows]).toEqual([2, "one\ntwo", ["1:0"]]);
    view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(0, 0, 0, 0), "above\n")]));
    view.document.apply(new List<TextEdit>([new TextEdit(TextRange.of(2, 1, 2, 1), "after")]));

    expect([view.changes.length, follows, view.editor.caret()]).toEqual([2, ["1:0", "2:0"], new TextPosition(2, 0)]);
  });

  it("types, breaks lines, deletes, moves and undoes with the keyboard, telling its owner each new selection", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("");
    view.editor.focus();

    await userEvent.keyboard("ab{Enter}cd{Backspace}{ArrowLeft}{Shift>}{ArrowUp}{/Shift}");
    await view.stableAsync();
    expect(view.document.text()).toBe("ab\nc");
    expect(view.carets()).toEqual(["1:0>0:0"]);
    expect(view.changes.length).toBeGreaterThan(5);
    await userEvent.keyboard(`{${MOD}>}z{/${MOD}}`);
    await view.stableAsync();
    expect(view.document.text()).toBe("ab\ncd");
  });

  it("leaves Tab and Shift+Tab to the page unless its owner lets Tab indent", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("ab");
    view.editor.focus();
    const back: KeyboardEvent = new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, cancelable: true });

    view.input.dispatchEvent(back);
    await userEvent.keyboard("{Tab}");
    await view.stableAsync();

    expect(back.defaultPrevented).toBe(false);
    expect(view.document.text()).toBe("ab");
    expect(document.activeElement).not.toBe(view.input);
  });

  it("indents with Tab when its owner allows it, pages by the lines in view, and leaves keys it doesn't use to the page", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(100), new RenderOptions(null, false, true));
    view.editor.focus();

    await userEvent.keyboard("{Tab}{PageDown}");
    await view.stableAsync();
    expect(view.document.lineText(0)).toBe("  line 0");
    expect(view.carets()).toEqual(["13:2>13:2"]);
    expect(view.scroller.scrollTop).toBeGreaterThan(0);
    const escape: KeyboardEvent = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    view.input.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(false);
    await userEvent.keyboard(`${TOP}{Shift>}{Tab}{/Shift}`);
    await view.stableAsync();
    expect(view.scroller.scrollTop).toBe(0);
    expect(view.document.lineText(0)).toBe("line 0");
    expect(document.activeElement).toBe(view.input);
  });

  it("runs a host's own key binding from the app's registries, ahead of the default for the same key", async () => {
    TestBed.inject(CodeEditorRegistries).registries.keyBindings.setUserRules(new List<IKeyBindingRule>([new KeyBindingRule(CoreCommands.cursorBottom.id, "mod+a")]));
    const view: EditorFixture = await EditorFixture.renderAsync("ab\ncd");
    view.editor.focus();

    await userEvent.keyboard(`{${MOD}>}a{/${MOD}}`);
    await view.stableAsync();
    TestBed.inject(CodeEditorRegistries).registries.keyBindings.setUserRules(new List<IKeyBindingRule>());

    expect(view.carets()).toEqual(["1:2>1:2"]);
  });

  it("waits for a key sequence's second chord, telling its owner the chord as the platform shows it, and drops it on another key, a click or the loss of focus", async () => {
    TestBed.inject(CodeEditorRegistries).registries.keyBindings.setUserRules(new List<IKeyBindingRule>([new KeyBindingRule(CoreCommands.cursorBottom.id, "ctrl+k ctrl+e")]));
    const view: EditorFixture = await EditorFixture.renderAsync("ab\ncd");
    const pendings: (string | null)[] = [];
    view.editor.keySequencePending.subscribe(t => pendings.push(t));
    view.editor.focus();

    await userEvent.keyboard("{Control>}k{/Control}{Control>}e{/Control}");
    await view.stableAsync();
    const moved: readonly string[] = view.carets();
    await userEvent.keyboard("{Control>}k{/Control}x");
    await userEvent.keyboard("{Control>}k{/Control}");
    view.scroller.dispatchEvent(new MouseEvent("mousedown", { button: 2, bubbles: true }));
    await userEvent.keyboard("{Control>}k{/Control}");
    view.input.blur();
    await view.stableAsync();
    TestBed.inject(CodeEditorRegistries).registries.keyBindings.setUserRules(new List<IKeyBindingRule>());

    const label: string = navigator.platform.startsWith("Mac") ? "⌃K" : "Ctrl+K";
    expect(moved).toEqual(["1:2>1:2"]);
    expect(view.document.text()).toBe("ab\ncd");
    expect(pendings).toEqual([label, null, label, null, label, null, label, null]);
  });

  it("leaves Home and End with Control to the page on Mac and goes to the document's ends with them elsewhere", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("ab\ncd");
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 1))]));
    view.editor.focus();
    const end: KeyboardEvent = new KeyboardEvent("keydown", { key: "End", code: "End", ctrlKey: true, cancelable: true });

    view.input.dispatchEvent(end);
    await view.stableAsync();

    const mac: boolean = navigator.platform.startsWith("Mac");
    expect(end.defaultPrevented).toBe(!mac);
    expect(view.carets()).toEqual([mac ? "0:1>0:1" : "1:2>1:2"]);
  });

  it("takes text, line breaks and replacements from input events, and leaves composing and other input to their own events", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("ab");
    const send = (inputType: string, data: string | null, isComposing: boolean = false): boolean =>
      view.input.dispatchEvent(new InputEvent("beforeinput", { inputType, data, isComposing, cancelable: true }));

    expect(send("insertReplacementText", "X")).toBe(false);
    send("insertParagraph", null);
    send("insertLineBreak", null);
    expect(send("deleteContentBackward", null)).toBe(false);
    expect(send("insertText", "y", true)).toBe(true);
    const composingKey: KeyboardEvent = new KeyboardEvent("keydown", { key: "Backspace", isComposing: true, cancelable: true });
    view.input.dispatchEvent(composingKey);
    await view.stableAsync();

    expect(composingKey.defaultPrevented).toBe(false);
    expect(view.document.text()).toBe("X\n\nab");
  });

  it("shows the composing text underlined at the caret and commits it once, as one step", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("ab");
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 1))]));
    view.input.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
    view.input.dispatchEvent(new CompositionEvent("compositionupdate", { data: "に" }));
    await view.stableAsync();

    const shown: HTMLElement = view.one(".nol-code-editor-composition");
    expect(shown.textContent).toBe("に");
    expect(getComputedStyle(shown).textDecorationLine).toBe("underline");
    expect(PageStyle.rem(shown.getBoundingClientRect().left)).toBe(PageStyle.rem(view.one(".nol-code-editor-caret").getBoundingClientRect().left));
    expect(PageStyle.rem(shown.getBoundingClientRect().top)).toBe(PageStyle.rem(view.lineBox(0).top));
    view.input.dispatchEvent(new CompositionEvent("compositionend", { data: "日本" }));
    view.input.dispatchEvent(new CompositionEvent("compositionend", { data: "" }));
    await view.stableAsync();

    expect(view.document.text()).toBe("a日本b");
    expect(view.all(".nol-code-editor-composition")).toHaveLength(0);
    expect(view.input.value).toBe("a日本b");
    view.history.undo();
    expect(view.document.text()).toBe("ab");
  });

  it("keeps the selected text when what is pasted holds no text, as a picture does", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("one\ntwo");
    const picture: DataTransfer = new DataTransfer();
    picture.items.add(new File([new Uint8Array([1])], "shot.png", { type: "image/png" }));
    const paste: ClipboardEvent = new ClipboardEvent("paste", { clipboardData: picture, cancelable: true });
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 0), new TextPosition(1, 1))]));

    view.input.dispatchEvent(paste);
    await view.stableAsync();

    expect(paste.defaultPrevented).toBe(true);
    expect(view.document.text()).toBe("one\ntwo");
    expect(view.carets()).toEqual(["0:0>1:1"]);
    view.input.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: "X", cancelable: true }));
    expect(view.document.text()).toBe("Xwo");
  });

  it("copies and cuts the selections and pastes a line at each caret", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("one\ntwo");
    const clipboard = (type: string, text: string = ""): ClipboardEvent => {
      const data: DataTransfer = new DataTransfer();
      data.setData("text/plain", text);
      const event: ClipboardEvent = new ClipboardEvent(type, { clipboardData: data, cancelable: true });
      view.input.dispatchEvent(event);

      return event;
    };

    expect(clipboard("copy").defaultPrevented).toBe(false);
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 0), new TextPosition(0, 1)), new TextSelection(new TextPosition(1, 0), new TextPosition(1, 1))]));
    const copied: ClipboardEvent = clipboard("copy");
    expect(copied.defaultPrevented).toBe(true);
    expect(copied.clipboardData?.getData("text/plain")).toBe("o\nt");
    expect(clipboard("cut").clipboardData?.getData("text/plain")).toBe("o\nt");
    expect(view.document.text()).toBe("ne\nwo");
    expect(clipboard("paste", "1\n2").defaultPrevented).toBe(true);
    await view.stableAsync();

    expect(view.document.text()).toBe("1ne\n2wo");
  });

  it("places, extends, adds and drags carets with the mouse, at the nearer edge of the character clicked, ignoring other buttons", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("hello world\nsecond line\nthird");
    const press = (type: string, line: number, column: number, init: MouseEventInit = {}, fraction: number = 0.2): void => {
      const left: number = view.columnLeft(line, column);
      const box: DOMRect = view.lineBox(line);
      const point: MouseEventInit = { clientX: left + (view.columnLeft(line, column + 1) - left) * fraction, clientY: box.top + box.height / 2 };
      const target: EventTarget = type === "mousedown" ? view.scroller : document;
      target.dispatchEvent(new MouseEvent(type, { ...point, bubbles: true, cancelable: true, button: 0, ...init }));
    };

    press("mousedown", 0, 3, {}, 0.7);
    press("mouseup", 0, 4);
    await view.stableAsync();
    expect(view.carets()).toEqual(["0:4>0:4"]);
    expect(document.activeElement).toBe(view.input);
    press("mousedown", 1, 3, { shiftKey: true });
    press("mousedown", 2, 2, { altKey: true });
    press("mousemove", 2, 4);
    press("mouseup", 2, 4);
    press("mousemove", 0, 0);
    press("mousedown", 0, 0, { button: 2 });
    await view.stableAsync();

    expect(view.carets()).toEqual(["0:4>1:3", "2:2>2:4"]);
    expect(view.all(".nol-code-editor-selection")).toHaveLength(3);
    press("mousedown", 0, 1);
    press("mousemove", 1, 2);
    await view.stableAsync();
    expect(view.carets()).toEqual(["0:1>1:2"]);
    view.scroller.dispatchEvent(new MouseEvent("mousedown", { clientX: 10_000, clientY: 10_000, bubbles: true, cancelable: true }));
    await view.stableAsync();
    expect(view.carets()).toEqual(["2:5>2:5"]);
    view.fixture.destroy();
    document.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0 }));
    expect(view.carets()).toEqual(["2:5>2:5"]);
  });

  it("drops a dragged text where the pointer is as one undo step, with a drop caret at that column while the drag is over the text", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("hello\nworld");
    const data: DataTransfer = new DataTransfer();
    data.setData("text/plain", "XY");
    const effects: readonly string[] = EditorFixture.effectsOf(data);
    const over: DragEvent = new DragEvent("dragover", { ...EditorFixture.pointAt(view, 1, 2), dataTransfer: data, bubbles: true, cancelable: true });

    view.scroller.dispatchEvent(over);
    await view.stableAsync();
    const caret: DOMRect = view.one(".nol-code-editor-drop-caret").getBoundingClientRect();
    expect([over.defaultPrevented, effects]).toEqual([true, ["copy"]]);
    expect(PageStyle.rem(caret.left - view.columnLeft(1, 2))).toBeCloseTo(0, 2);
    expect([PageStyle.rem(caret.top - view.lineBox(1).top), PageStyle.rem(caret.height - view.lineBox(1).height)]).toEqual([0, 0]);
    view.scroller.dispatchEvent(new DragEvent("dragleave", { bubbles: true }));
    await view.stableAsync();
    expect(view.all(".nol-code-editor-drop-caret")).toHaveLength(0);
    view.scroller.dispatchEvent(over);
    view.scroller.dispatchEvent(new DragEvent("drop", { ...EditorFixture.pointAt(view, 1, 2), dataTransfer: data, bubbles: true, cancelable: true }));
    await view.stableAsync();

    expect([view.document.text(), view.carets(), view.all(".nol-code-editor-drop-caret").length]).toEqual(["hello\nwoXYrld", ["1:2>1:4"], 0]);
    expect(document.activeElement).toBe(view.input);
    await userEvent.keyboard(`{${MOD}>}z{/${MOD}}`);
    expect(view.document.text()).toBe("hello\nworld");
  });

  it("refuses a dropped file, a drop with no plain text and any drop when read-only, keeping the browser from opening what was dropped", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("hello");
    const locked: EditorFixture = await EditorFixture.renderAsync("hello", new RenderOptions(null, true));
    const file: DataTransfer = new DataTransfer();
    file.items.add(new File(["x"], "a.txt", { type: "text/plain" }));
    const markup: DataTransfer = new DataTransfer();
    markup.setData("text/html", "<b>x</b>");
    const text: DataTransfer = new DataTransfer();
    text.setData("text/plain", "x");
    const effects: readonly (readonly string[])[] = [file, markup, text].map(t => EditorFixture.effectsOf(t));
    const events: DragEvent[] = [];
    const send = (target: EditorFixture, data: DataTransfer | null): void => {
      for (const type of ["dragover", "drop"]) {
        const event: DragEvent = new DragEvent(type, { ...EditorFixture.pointAt(target, 0, 1), dataTransfer: data, bubbles: true, cancelable: true });
        events.push(event);
        target.scroller.dispatchEvent(event);
      }
    };

    send(view, file);
    send(view, markup);
    send(view, null);
    send(locked, text);
    await view.stableAsync();
    await locked.stableAsync();

    expect(events.map(t => t.defaultPrevented)).toEqual(Array.from({ length: 8 }, () => true));
    expect(effects).toEqual([["none"], ["none"], ["none"]]);
    expect([view.document.text(), locked.document.text()]).toEqual(["hello", "hello"]);
    expect([...view.all(".nol-code-editor-drop-caret"), ...locked.all(".nol-code-editor-drop-caret")]).toHaveLength(0);
  });

  it("moves the selected text by dragging it within the view as one undo step, with a drop caret, and places the caret on a click inside it", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("hello world\nsecond line");
    const mouse = (target: EventTarget, type: string, line: number, column: number): void => {
      target.dispatchEvent(new MouseEvent(type, { ...EditorFixture.pointAt(view, line, column), bubbles: true, cancelable: true, button: 0 }));
    };
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 0), new TextPosition(0, 5))]));
    await view.stableAsync();

    mouse(view.scroller, "mousedown", 0, 2);
    mouse(document, "mousemove", 1, 6);
    await view.stableAsync();
    const caret: DOMRect = view.one(".nol-code-editor-drop-caret").getBoundingClientRect();
    expect([PageStyle.rem(caret.top - view.lineBox(1).top), view.carets()]).toEqual([0, ["0:0>0:5"]]);
    expect(PageStyle.rem(caret.left - view.columnLeft(1, 6))).toBeCloseTo(0, 2);
    mouse(document, "mouseup", 1, 6);
    await view.stableAsync();
    expect([view.document.text(), view.carets(), view.all(".nol-code-editor-drop-caret").length]).toEqual([" world\nsecondhello line", ["1:6>1:11"], 0]);
    await userEvent.keyboard(`{${MOD}>}z{/${MOD}}`);
    await view.stableAsync();
    expect([view.document.text(), view.carets()]).toEqual(["hello world\nsecond line", ["0:0>0:5"]]);

    mouse(view.scroller, "mousedown", 0, 2);
    mouse(document, "mouseup", 0, 2);
    await view.stableAsync();
    expect(view.carets()).toEqual(["0:2>0:2"]);
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 0), new TextPosition(0, 5))]));
    mouse(view.scroller, "mousedown", 0, 2);
    view.fixture.destroy();
    document.dispatchEvent(new MouseEvent("mouseup", { clientX: 0, clientY: 0 }));
    expect(view.document.text()).toBe("hello world\nsecond line");
  });

  it("draws a selection across lines in either direction, past the end of each line it crosses, and not on a line it only touches", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("abc\n\ndef\nghi");
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(2, 1), new TextPosition(0, 1)), new TextSelection(new TextPosition(3, 1), new TextPosition(3, 1))]));
    await view.stableAsync();

    const shapes: readonly DOMRect[] = view.all(".nol-code-editor-selection").map(t => t.getBoundingClientRect());
    expect(shapes).toHaveLength(3);
    expect(shapes.map(t => PageStyle.rem(t.height))).toEqual([1.125, 1.125, 1.125]);
    expect(PageStyle.rem(shapes[0]?.left ?? 0)).toBeCloseTo(PageStyle.rem(view.columnLeft(0, 1)), 2);
    expect(PageStyle.rem(shapes[0]?.right ?? 0)).toBeGreaterThan(PageStyle.rem(view.columnLeft(0, 3)));
    expect(PageStyle.rem(shapes[1]?.left ?? 0)).toBeCloseTo(PageStyle.rem(view.columnLeft(2, 0)), 2);
    expect(PageStyle.rem(shapes[2]?.right ?? 0)).toBeCloseTo(PageStyle.rem(view.columnLeft(2, 1)), 2);
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 1), new TextPosition(1, 0))]));
    await view.stableAsync();
    expect(view.all(".nol-code-editor-selection")).toHaveLength(1);
  });

  it("holds the caret's line and the lines around it in its text field, named by its owner, for screen readers", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(20));

    expect(view.input.getAttribute("aria-label")).toBe("Code");
    expect(view.input.value).toBe("line 0\nline 1\nline 2\nline 3");
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(10, 2))]));
    await view.stableAsync();
    expect(view.input.value).toBe("line 7\nline 8\nline 9\nline 10\nline 11\nline 12\nline 13");
    expect(view.input.selectionStart).toBe(23);
    expect(view.one(".nol-code-editor-lines").getAttribute("aria-hidden")).toBe("true");
  });

  it("mirrors the selection into its text field, in its direction, clipped to the lines the field holds", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync(EditorFixture.lines(20));
    const mirrored = async (anchor: TextPosition, head: TextPosition): Promise<readonly (number | string | null)[]> => {
      view.editor.select(new List<TextSelection>([new TextSelection(anchor, head)]));
      await view.stableAsync();

      return [view.input.selectionStart, view.input.selectionEnd, view.input.selectionDirection];
    };

    expect(await mirrored(new TextPosition(10, 2), new TextPosition(11, 3))).toEqual([16, 25, "forward"]);
    expect(await mirrored(new TextPosition(11, 3), new TextPosition(10, 2))).toEqual([23, 32, "backward"]);
    expect(await mirrored(new TextPosition(0, 0), new TextPosition(10, 2))).toEqual([0, 23, "forward"]);
    expect(await mirrored(new TextPosition(19, 0), new TextPosition(10, 2))).toEqual([23, 52, "backward"]);
  });

  it("moves but doesn't edit when read-only", async () => {
    const view: EditorFixture = await EditorFixture.renderAsync("ab", new RenderOptions(null, true));
    view.editor.focus();

    await userEvent.keyboard("x{ArrowRight}{Backspace}");
    await view.stableAsync();

    expect(view.input.readOnly).toBe(true);
    expect(view.document.text()).toBe("ab");
    expect(view.carets()).toEqual(["0:1>0:1"]);
  });

  it("renders more lines when it grows, and tells its owner a selection set before it first renders", async () => {
    const fixture: ComponentFixture<CodeEditorComponent> = TestBed.createComponent(CodeEditorComponent);
    const text: TextDocument = TextDocument.fromText(EditorFixture.lines(200));
    const history: UndoHistory = new UndoHistory(text);
    fixture.componentRef.setInput("document", text);
    fixture.componentRef.setInput("history", history);
    fixture.componentRef.setInput("label", "Code");
    const view: EditorFixture = new EditorFixture(fixture, text, history);
    fixture.componentInstance.select(new List<TextSelection>([new TextSelection(new TextPosition(1, 1))]));
    fixture.nativeElement.style.height = "5rem";
    fixture.autoDetectChanges();
    await fixture.whenStable();
    await DomWait.untilAsync("the lines render", () => view.all(".nol-code-editor-line").length > 0);
    const before: number = view.all(".nol-code-editor-line").length;

    fixture.nativeElement.style.height = "30rem";

    await DomWait.untilAsync("more lines render", () => view.all(".nol-code-editor-line").length > before);
    expect(view.carets()).toEqual(["1:1>1:1"]);
    expect(view.changes).toHaveLength(1);
  });
});
