/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ComponentFixture } from "@angular/core/testing";
import { TextDocument, TextPosition, TextRange, TextSelection } from "@noldova/code.editor";
import { TextMateTokenizer } from "@noldova/code.editor.textmate";
import { List } from "@noldova/context.collections";
import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";
import { userEvent } from "vitest/browser";

import { CodeFold } from "../../src/app/models/folding/code-fold.ts";
import { DomWait } from "./dom-wait.fixture.ts";
import { EditorFixture } from "./editor.fixture.ts";
import { RenderOptions } from "./render-options.fixture.ts";
import { StepMeasure } from "./step-measure.fixture.ts";
import { StepTrace } from "./step-trace.fixture.ts";
import { TraceCpu } from "./trace-cpu.fixture.ts";

export class LargeFileRun {
  public static readonly OPEN: string = "open with fromText";
  public static readonly FIRST_PAINT: string = "first paint";
  public static readonly HIGHLIGHTED_FIRST_PAINT: string = "highlighted first paint";
  public static readonly COPY: string = "select all and copy, the editor's part";
  public static readonly CLIPBOARD_WRITE: string = "the clipboard's setData of the copied text";
  public static readonly KEYSTROKE_FRAME: string = "a keystroke in the middle, the slowest of 20, work before the frame";
  public static readonly SCROLL_FRAME: string = "a scroll frame, the slowest of 30, work before the frame";
  public static readonly HIGHLIGHTED_KEYSTROKE_FRAME: string = "highlighted, a keystroke in the middle, the slowest of 20, work before the frame";
  public static readonly HIGHLIGHTED_SCROLL_FRAME: string = "highlighted, a scroll frame, the slowest of 30, work before the frame";
  public static readonly WRAPPED_KEYSTROKE_FRAME: string = "wrapped, a keystroke in the middle, the slowest of 20, work before the frame";
  public static readonly WRAPPED_SCROLL_FRAME: string = "wrapped, a scroll frame, the slowest of 30, work before the frame";
  public static readonly FOLDED_SCROLL_FRAME: string = "folded, a scroll frame, the slowest of 30, work before the frame";
  private static readonly LONG_LINE: string = "a line far wider than the view ".repeat(12);
  private static readonly LONG_EVERY: number = 100;
  private static readonly NARROW: string = "16rem";
  private static readonly PRESSES: number = 20;
  private static readonly PRESSED: string = "x";
  private static readonly PRESSED_CODE: string = "KeyX";
  private static readonly BLOCK: readonly string[] = ["const value = 1;", "if (value) {", "  call(value);", "}", "", "let name = \"text\";", "name += value;", "return name;", "// note", "end();"];
  private static readonly MOD: string = navigator.platform.startsWith("Mac") ? "Meta" : "Control";
  private static readonly REPLACE: string = navigator.platform.startsWith("Mac") ? "{Meta>}{Alt>}f{/Alt}{/Meta}" : "{Control>}h{/Control}";
  private static readonly RANGE_LINES: number = 50_000;
  private static readonly SCROLL_FRAMES: number = 30;
  private static readonly SCROLL_STEP: number = 100;
  private static readonly BACKGROUND_MILLISECONDS: number = 1000;
  private static readonly CLOSINGS: number = 5;
  private static readonly SEARCH_BOUND: number = 600_000;
  private static readonly STATUS: string = ".nol-find-bar-status";
  private static readonly NO_RESULTS: string = "No results";
  private static readonly REPLACE_ALL: string = "button[aria-label='Replace all']";
  private static readonly LINE_NUMBER: string = ".nol-code-editor-line-number";
  private static readonly PLAIN_TEXT: string = "text/plain";

  public static textOf(lines: number): string {
    const block: string = LargeFileRun.BLOCK.join("\n") + "\n";

    return block.repeat(lines / LargeFileRun.BLOCK.length - 1) + LargeFileRun.BLOCK.slice(0, -1).join("\n") + "\nneedle();";
  }

  public static measureOf(measures: readonly StepMeasure[], name: string): StepMeasure {
    const measure: StepMeasure | undefined = measures.find(t => t.name === name);
    if (Object.isUndefined(measure))
      throw new Error(`The run measured no step named "${name}".`);

    return measure;
  }

  public static async measureAsync(name: string, work: () => Promise<void>): Promise<StepMeasure> {
    let longest: number = 0;
    const observer: PerformanceObserver = new PerformanceObserver(list => {
      for (const entry of list.getEntries())
        longest = Math.max(longest, entry.duration);
    });
    observer.observe({ type: "longtask" });
    const trace: StepTrace = await StepTrace.startAsync();
    let milliseconds: number = 0;
    try {
      const start: number = performance.now();
      trace.markStart();
      await work();
      milliseconds = performance.now() - start;
      trace.markStop();
      await LargeFileRun.nextFrameAsync();
      for (const entry of observer.takeRecords())
        longest = Math.max(longest, entry.duration);
    }
    catch (error: unknown) {
      observer.disconnect();
      await trace.stopAsync();
      throw error;
    }
    observer.disconnect();
    const cpu: TraceCpu = await trace.endAsync();

    return new StepMeasure(name, milliseconds, longest, cpu);
  }

  public static async plainAsync(lines: number): Promise<readonly StepMeasure[]> {
    const text: string = LargeFileRun.textOf(lines);
    const measures: StepMeasure[] = [];
    measures.push(await LargeFileRun.measureAsync(LargeFileRun.OPEN, () => {
      TextDocument.fromText(text);

      return Promise.resolve();
    }));
    let document: TextDocument = TextDocument.fromText(String.empty);
    measures.push(await LargeFileRun.measureAsync("open with fromTextAsync", async () => {
      document = await TextDocument.fromTextAsync(text);
    }));
    let view: EditorFixture | null = null;
    measures.push(await LargeFileRun.measureAsync(LargeFileRun.FIRST_PAINT, async () => {
      view = await EditorFixture.renderDocumentAsync(document);
      await LargeFileRun.nextFrameAsync();
    }));
    const shown: EditorFixture = LargeFileRun.required<EditorFixture>(view);
    shown.editor.focus();
    await shown.stableAsync();
    measures.push(await LargeFileRun.measureAsync("keystroke at the start", () => LargeFileRun.typeAsync(shown, "x")));
    await LargeFileRun.selectAsync(shown, Math.floor(lines / 2));
    measures.push(await LargeFileRun.measureAsync("keystroke in the middle", () => LargeFileRun.typeAsync(shown, "y")));
    measures.push(await LargeFileRun.measureAsync("10 keystrokes in the middle", () => LargeFileRun.typeAsync(shown, "abcdefghij")));
    measures.push(await LargeFileRun.measureAsync("scroll jump to the middle", async () => {
      await shown.scrollToAsync(shown.scroller.scrollHeight / 2);
      await LargeFileRun.nextFrameAsync();
    }));
    measures.push(await LargeFileRun.measureAsync("30 scroll frames", () => LargeFileRun.scrollAsync(shown)));
    measures.push(await LargeFileRun.keystrokeFramesAsync(LargeFileRun.KEYSTROKE_FRAME, shown));
    measures.push(await LargeFileRun.scrollFramesAsync(LargeFileRun.SCROLL_FRAME, shown.scroller, shown.fixture));
    measures.push(await LargeFileRun.measureAsync("find a word only on the last line", () => LargeFileRun.findAsync(shown, `{${LargeFileRun.MOD}>}f{/${LargeFileRun.MOD}}`, "needle")));
    await userEvent.keyboard("{Escape}");
    shown.editor.focus();
    await shown.stableAsync();
    measures.push(...await LargeFileRun.copyAsync(shown, document.length));
    measures.push(await LargeFileRun.measureAsync("an app reads text()", () => {
      LargeFileRun.requireLength("text()", document.text().length, document.length);

      return Promise.resolve();
    }));
    measures.push(await LargeFileRun.measureAsync("an app reads the text by textIn, 50,000 lines at a time", () => {
      let read: number = 0;
      let line: number = 0;
      while (line + LargeFileRun.RANGE_LINES < document.lineCount) {
        read += document.textIn(new TextRange(new TextPosition(line, 0), new TextPosition(line + LargeFileRun.RANGE_LINES, 0))).length;
        line += LargeFileRun.RANGE_LINES;
      }
      LargeFileRun.requireLength("The ranges", read, document.offsetAt(new TextPosition(line, 0)));

      return Promise.resolve();
    }));
    shown.fixture.destroy();

    return measures;
  }

  // Opens the document highlighted, making a new TypeScript tokenizer as part of its first screen, as an app's first highlighted open does.
  public static async highlightedAsync(lines: number): Promise<readonly StepMeasure[]> {
    const document: TextDocument = await TextDocument.fromTextAsync(LargeFileRun.textOf(lines));
    const measures: StepMeasure[] = [];
    let view: EditorFixture | null = null;
    let made: TextMateTokenizer | null = null;
    measures.push(await LargeFileRun.measureAsync(LargeFileRun.HIGHLIGHTED_FIRST_PAINT, async () => {
      made = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), createJavaScriptRegexEngine());
      view = await EditorFixture.renderDocumentAsync(document, new RenderOptions(made));
      await LargeFileRun.nextFrameAsync();
    }));
    const tokenizer: TextMateTokenizer = LargeFileRun.required<TextMateTokenizer>(made);
    const shown: EditorFixture = LargeFileRun.required<EditorFixture>(view);
    measures.push(await LargeFileRun.measureAsync("highlighted, 1 s of background work after opening", () => new Promise<void>(resolve => setTimeout(resolve, LargeFileRun.BACKGROUND_MILLISECONDS))));
    shown.editor.focus();
    await LargeFileRun.selectAsync(shown, Math.floor(lines / 2));
    measures.push(await LargeFileRun.measureAsync("highlighted, 10 keystrokes in the middle", () => LargeFileRun.typeAsync(shown, "abcdefghij")));
    measures.push(await LargeFileRun.measureAsync("highlighted, 30 scroll frames", () => LargeFileRun.scrollAsync(shown)));
    measures.push(await LargeFileRun.keystrokeFramesAsync(LargeFileRun.HIGHLIGHTED_KEYSTROKE_FRAME, shown));
    measures.push(await LargeFileRun.scrollFramesAsync(LargeFileRun.HIGHLIGHTED_SCROLL_FRAME, shown.scroller, shown.fixture));
    shown.fixture.destroy();
    tokenizer[Symbol.dispose]();

    return measures;
  }

  // Every line but the first and the last goes in one step and comes back, with typing after each.
  public static async deleteAsync(lines: number): Promise<readonly StepMeasure[]> {
    const shown: EditorFixture = await EditorFixture.renderDocumentAsync(TextDocument.fromText(LargeFileRun.textOf(lines)));
    const measures: StepMeasure[] = [];
    const length: number = shown.document.length;
    shown.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(1, 0), new TextPosition(lines - 1, 0))]));
    shown.editor.focus();
    await shown.stableAsync();
    measures.push(await LargeFileRun.measureAsync("delete nearly every line", () => LargeFileRun.changeAsync(shown, () => userEvent.keyboard("{Delete}"))));
    measures.push(await LargeFileRun.measureAsync("undo the deletion", () => LargeFileRun.changeAsync(shown, () => LargeFileRun.undoAsync())));
    LargeFileRun.requireLength("The undo", shown.document.length, length);
    await LargeFileRun.selectAsync(shown, Math.floor(lines / 2));
    measures.push(await LargeFileRun.measureAsync("the first keystroke after the undo", () => LargeFileRun.typeAsync(shown, "y")));
    measures.push(await LargeFileRun.keystrokeFramesAsync("a keystroke after the undo, the slowest of 20, work before the frame", shown));
    shown.fixture.destroy();

    return measures;
  }

  // One step that edits many places at once, and its undo: 4 of 10 lines hold a match, 9 of 10 get an indent.
  public static async manyEditsAsync(lines: number): Promise<readonly StepMeasure[]> {
    const text: string = LargeFileRun.textOf(lines);
    const shown: EditorFixture = await EditorFixture.renderDocumentAsync(TextDocument.fromText(text));
    const measures: StepMeasure[] = [];
    shown.editor.focus();
    await shown.stableAsync();
    await LargeFileRun.findAsync(shown, LargeFileRun.REPLACE, "value");
    measures.push(await LargeFileRun.measureAsync("replace every match", () => LargeFileRun.changeAsync(shown, () => userEvent.click(shown.one(LargeFileRun.REPLACE_ALL)))));
    LargeFileRun.requireLength("Replace all", shown.document.length, text.replaceAll("value", String.empty).length);
    shown.editor.focus();
    measures.push(await LargeFileRun.measureAsync("undo the replacing", () => LargeFileRun.changeAsync(shown, () => LargeFileRun.undoAsync())));
    LargeFileRun.requireLength("The undo", shown.document.length, text.length);
    await userEvent.keyboard("{Escape}");
    shown.fixture.componentRef.setInput("tabIndents", true);
    shown.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(0, 0), new TextPosition(lines - 1, 1))]));
    shown.editor.focus();
    await shown.stableAsync();
    measures.push(await LargeFileRun.measureAsync("indent every line", () => LargeFileRun.changeAsync(shown, () => userEvent.keyboard("{Tab}"))));
    measures.push(await LargeFileRun.measureAsync("undo the indent", () => LargeFileRun.changeAsync(shown, () => LargeFileRun.undoAsync())));
    LargeFileRun.requireLength("The second undo", shown.document.length, text.length);
    shown.fixture.destroy();

    return measures;
  }

  // Wrapping on, a narrower view, and typing and scrolling after it, with one line in 100 wider than the view.
  public static async wrappedAsync(lines: number): Promise<readonly StepMeasure[]> {
    const short: string = LargeFileRun.BLOCK.join("\n") + "\n";
    const block: string = short.repeat(LargeFileRun.LONG_EVERY / LargeFileRun.BLOCK.length - 1) + LargeFileRun.BLOCK.slice(0, -1).join("\n") + `\n${LargeFileRun.LONG_LINE}\n`;
    const document: TextDocument = await TextDocument.fromTextAsync(block.repeat(lines / LargeFileRun.LONG_EVERY).slice(0, -1));
    const shown: EditorFixture = await EditorFixture.renderDocumentAsync(document);
    const measures: StepMeasure[] = [];
    let rows: number = 1;
    const wrappedAsync = async (change: () => void): Promise<void> => {
      change();
      await DomWait.untilAsync("every line is broken", () => {
        const counts: ReadonlyMap<number, number> = shown.editor.wrappedLines();

        return counts.size === lines / LargeFileRun.LONG_EVERY && (counts.get(lines - 1) ?? 1) > rows;
      }, LargeFileRun.SEARCH_BOUND);
      await shown.stableAsync();
      await LargeFileRun.nextFrameAsync();
      rows = shown.editor.wrappedLines().get(lines - 1) ?? 1;
    };
    shown.editor.focus();
    await LargeFileRun.selectAsync(shown, Math.floor(lines / 2));
    measures.push(await LargeFileRun.measureAsync("turn wrap on, until every line is broken", () => wrappedAsync(() => shown.fixture.componentRef.setInput("wrap", true))));
    measures.push(await LargeFileRun.measureAsync("make the wrapped view narrower, until every line is broken", () => wrappedAsync(() => {
      shown.host.style.width = LargeFileRun.NARROW;
    })));
    await LargeFileRun.selectAsync(shown, Math.floor(lines / 2));
    measures.push(await LargeFileRun.keystrokeFramesAsync(LargeFileRun.WRAPPED_KEYSTROKE_FRAME, shown));
    measures.push(await LargeFileRun.scrollFramesAsync(LargeFileRun.WRAPPED_SCROLL_FRAME, shown.scroller, shown.fixture));
    shown.fixture.destroy();

    return measures;
  }

  // A headed fold in each block of ten lines, as many as code of that length has.
  public static async foldedAsync(lines: number): Promise<readonly StepMeasure[]> {
    const shown: EditorFixture = await EditorFixture.renderDocumentAsync(await TextDocument.fromTextAsync(LargeFileRun.textOf(lines)));
    const measures: StepMeasure[] = [];
    const every: number = LargeFileRun.BLOCK.length;
    const count: number = lines / every;
    const middle: number = Math.floor(count / 2);
    const showAsync = async (folds: readonly CodeFold[], line: number, isShown: boolean): Promise<void> => {
      shown.fixture.componentRef.setInput("folds", new List<CodeFold>(folds));
      await shown.stableAsync();
      await LargeFileRun.nextFrameAsync();
      if ([...shown.host.querySelectorAll(LargeFileRun.LINE_NUMBER)].some(t => t.textContent.trim() === String(line + 1)) !== isShown)
        throw new Error(`The folds ${isShown ? "hide" : "show"} line ${line}.`);
    };
    const folds: readonly CodeFold[] = Array.from({ length: count }, (_, i) => new CodeFold(i * every + 2, 2, true, null, true, null, true));
    const opened: readonly CodeFold[] = folds.with(middle, new CodeFold(middle * every + 2, 2, false, null, true, null, true));
    shown.editor.focus();
    const closings: StepMeasure[] = [];
    for (let closing: number = 0; closing < LargeFileRun.CLOSINGS; closing++) {
      await showAsync([], 2, true);
      closings.push(await LargeFileRun.measureAsync("fold every block, the middle of 5", () => showAsync(folds, 2, false)));
    }
    measures.push(StepMeasure.middleOf(closings));
    await LargeFileRun.selectAsync(shown, middle * every);
    measures.push(await LargeFileRun.measureAsync("open one fold in the middle", () => showAsync(opened, middle * every + 2, true)));
    measures.push(await LargeFileRun.measureAsync("close it again", () => showAsync(folds, middle * every + 2, false)));
    measures.push(await LargeFileRun.measureAsync("move the caret down past 5 folds", () => LargeFileRun.typeAsync(shown, "{ArrowDown}".repeat(5 * (every - 2)))));
    if (shown.editor.caret().line !== (middle + 5) * every)
      throw new Error(`The caret is on line ${shown.editor.caret().line}, not ${(middle + 5) * every}.`);
    measures.push(await LargeFileRun.scrollFramesAsync(LargeFileRun.FOLDED_SCROLL_FRAME, shown.scroller, shown.fixture));
    shown.fixture.destroy();

    return measures;
  }

  private static undoAsync(): Promise<void> {
    return userEvent.keyboard(`{${LargeFileRun.MOD}>}z{/${LargeFileRun.MOD}}`);
  }

  private static async changeAsync(view: EditorFixture, change: () => Promise<void>): Promise<void> {
    const version: number = view.document.version;
    await change();
    await view.stableAsync();
    await LargeFileRun.nextFrameAsync();
    if (view.document.version === version)
      throw new Error("The step changed nothing.");
  }

  private static async findAsync(view: EditorFixture, keys: string, word: string): Promise<void> {
    await userEvent.keyboard(keys);
    await userEvent.keyboard(word);
    await DomWait.untilAsync("the search ends", () => {
      const status: string = view.host.querySelector(LargeFileRun.STATUS)?.textContent ?? "+";

      return status !== LargeFileRun.NO_RESULTS && !status.endsWith("+");
    }, LargeFileRun.SEARCH_BOUND);
  }

  private static nextFrameAsync(): Promise<void> {
    return new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  }

  private static async copyAsync(view: EditorFixture, length: number): Promise<readonly StepMeasure[]> {
    const selected: StepMeasure = await LargeFileRun.measureAsync(LargeFileRun.COPY, async () => {
      await userEvent.keyboard(`{${LargeFileRun.MOD}>}a{/${LargeFileRun.MOD}}`);
      await view.stableAsync();
    });
    const data: DataTransfer = new DataTransfer();
    const write: (format: string, text: string) => void = data.setData.bind(data);
    let written: number = 0;
    data.setData = (format: string, text: string): void => {
      const start: number = performance.now();
      write(format, text);
      written += performance.now() - start;
    };
    const tasks: PerformanceEntry[] = [];
    const observer: PerformanceObserver = new PerformanceObserver(list => tasks.push(...list.getEntries()));
    observer.observe({ type: "longtask" });
    const trace: StepTrace = await StepTrace.startAsync();
    const start: number = performance.now();
    let copied: number = 0;
    let settled: number = 0;
    try {
      trace.markStart();
      view.input.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
      copied = performance.now() - start;
      await view.stableAsync();
      await LargeFileRun.nextFrameAsync();
      settled = performance.now() - start;
      trace.markStop();
      tasks.push(...observer.takeRecords());
    }
    catch (error: unknown) {
      observer.disconnect();
      await trace.stopAsync();
      throw error;
    }
    observer.disconnect();
    const traced: TraceCpu = await trace.endAsync();
    LargeFileRun.requireLength("The copy", data.getData(LargeFileRun.PLAIN_TEXT).length, length);
    const longest: number = Math.max(copied - written, ...tasks.map(t => t.startTime <= start && start < t.startTime + t.duration ? t.duration - written : t.duration));

    return [new StepMeasure(LargeFileRun.COPY, selected.milliseconds + settled - written, Math.max(selected.longestTask, longest),
      new TraceCpu(Math.max(selected.cpu.longestTask, Math.min(longest, traced.longestTask)), selected.cpu.total + traced.total)),
    new StepMeasure(LargeFileRun.CLIPBOARD_WRITE, written, written, traced)];
  }

  private static async typeAsync(view: EditorFixture, keys: string): Promise<void> {
    await userEvent.keyboard(keys);
    await view.stableAsync();
    await LargeFileRun.nextFrameAsync();
  }

  private static async selectAsync(view: EditorFixture, line: number): Promise<void> {
    view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(line, 0))]));
    await view.stableAsync();
    await LargeFileRun.nextFrameAsync();
  }

  private static async scrollAsync(view: EditorFixture): Promise<void> {
    for (let step: number = 0; step < LargeFileRun.SCROLL_FRAMES; step++) {
      await view.scrollToAsync(view.scroller.scrollTop + LargeFileRun.SCROLL_STEP);
      await LargeFileRun.nextFrameAsync();
    }
  }

  private static async keystrokeFramesAsync(name: string, view: EditorFixture): Promise<StepMeasure> {
    let slowest: number = 0;
    const before: number = view.document.length;
    const measure: StepMeasure = await LargeFileRun.measureAsync(name, async () => {
      for (let press: number = 0; press < LargeFileRun.PRESSES; press++) {
        const start: number = performance.now();
        view.input.dispatchEvent(new KeyboardEvent("keydown", { key: LargeFileRun.PRESSED, code: LargeFileRun.PRESSED_CODE, bubbles: true, cancelable: true }));
        view.input.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: LargeFileRun.PRESSED, bubbles: true, cancelable: true }));
        view.fixture.detectChanges();
        view.host.getBoundingClientRect();
        slowest = Math.max(slowest, performance.now() - start);
        await LargeFileRun.nextFrameAsync();
      }
    });
    LargeFileRun.requireLength("The keystrokes", view.document.length - before, LargeFileRun.PRESSES);

    return new StepMeasure(name, slowest, measure.longestTask, measure.cpu, true);
  }

  public static async scrollFramesAsync(name: string, scroller: HTMLElement, fixture: ComponentFixture<unknown>): Promise<StepMeasure> {
    let slowest: number = 0;
    const before: number = scroller.scrollTop;
    const measure: StepMeasure = await LargeFileRun.measureAsync(name, async () => {
      for (let frame: number = 0; frame < LargeFileRun.SCROLL_FRAMES; frame++) {
        const start: number = performance.now();
        scroller.scrollTop += LargeFileRun.SCROLL_STEP;
        scroller.dispatchEvent(new Event("scroll"));
        fixture.detectChanges();
        scroller.getBoundingClientRect();
        slowest = Math.max(slowest, performance.now() - start);
        await LargeFileRun.nextFrameAsync();
      }
    });
    LargeFileRun.requireMoved(Math.round(scroller.scrollTop - before), LargeFileRun.SCROLL_FRAMES * LargeFileRun.SCROLL_STEP);

    return new StepMeasure(name, slowest, measure.longestTask, measure.cpu, true);
  }

  private static required<T>(value: T | null): T {
    if (Object.isNull(value))
      throw new Error("The editor did not open.");

    return value;
  }

  private static requireLength(what: string, actual: number, expected: number): void {
    if (actual !== expected)
      throw new Error(`${what} gave ${actual} characters, not ${expected}.`);
  }

  private static requireMoved(actual: number, expected: number): void {
    if (actual !== expected)
      throw new Error(`The scroll frames moved the view ${actual} pixels, not ${expected}.`);
  }
}
