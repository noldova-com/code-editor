/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextPosition, TextSelection } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";

import { EditorFixture } from "./editor.fixture.ts";

export class ScrolledEditorFixture {
  private static readonly LINES: number = 200;
  private static readonly WORDS: string = "word ".repeat(60);

  public readonly view: EditorFixture;

  public constructor(view: EditorFixture) {
    this.view = view;
  }

  public get place(): readonly number[] {
    return [this.view.scroller.scrollTop, this.view.scroller.scrollLeft];
  }

  public get showsCaret(): boolean {
    const box: DOMRect = this.view.scroller.getBoundingClientRect();

    return this.view.all(".nol-code-editor-caret").map(t => t.getBoundingClientRect()).some(t => t.top >= Math.floor(box.top) && t.bottom <= Math.ceil(box.bottom));
  }

  public get middleLine(): number {
    return Number(this.view.texts(".nol-code-editor-line")[this.middleRow()]?.split(" ")[1]);
  }

  public get middleColumn(): number {
    const row: number = this.middleRow();
    const box: DOMRect = this.view.scroller.getBoundingClientRect();
    const start: number = this.view.columnLeft(row, 0);

    return Math.floor((box.left + box.width / 2 - start) / (this.view.columnLeft(row, 1) - start));
  }

  public async scrollAsync(line: number, left: number): Promise<void> {
    this.view.scroller.scrollLeft = left;
    await this.view.scrollToAsync(line * this.view.lineBox(0).height);
    await this.settledAsync();
  }

  public async settledAsync(): Promise<void> {
    await this.view.stableAsync();
    await EditorFixture.nextFrameAsync();
    await EditorFixture.nextFrameAsync();
  }

  public async leaveCaretAsync(line: number, column: number): Promise<void> {
    this.view.editor.focus();
    this.view.editor.select(new List<TextSelection>([new TextSelection(new TextPosition(line, column))]));
    await this.settledAsync();
    this.view.input.blur();
  }

  public press(init: MouseEventInit = {}): void {
    const point: MouseEventInit = { ...this.pointBelowMiddle(0), ...init };
    this.view.scroller.dispatchEvent(new MouseEvent("mousedown", point));
    document.dispatchEvent(new MouseEvent("mouseup", point));
  }

  public select(rows: number, init: MouseEventInit = {}): void {
    const end: MouseEventInit = { ...this.pointBelowMiddle(rows), ...init };
    this.view.scroller.dispatchEvent(new MouseEvent("mousedown", { ...this.pointBelowMiddle(0), ...init }));
    document.dispatchEvent(new MouseEvent("mousemove", end));
    document.dispatchEvent(new MouseEvent("mouseup", end));
  }

  public drop(text: string): void {
    const dataTransfer: DataTransfer = new DataTransfer();
    dataTransfer.setData("text/plain", text);
    this.view.scroller.dispatchEvent(new DragEvent("drop", { ...this.pointBelowMiddle(0), dataTransfer }));
  }

  private pointBelowMiddle(rows: number): MouseEventInit {
    return { ...EditorFixture.pointAt(this.view, this.middleRow() + rows, this.middleColumn), bubbles: true, cancelable: true, button: 0 };
  }

  private middleRow(): number {
    const box: DOMRect = this.view.scroller.getBoundingClientRect();
    const middle: number = box.top + box.height / 2;

    return this.view.all(".nol-code-editor-line").findIndex(t => t.getBoundingClientRect().bottom > middle);
  }

  public static async renderAsync(): Promise<ScrolledEditorFixture> {
    const text: string = Array.from({ length: ScrolledEditorFixture.LINES }, (_, i) => `line ${i} ${ScrolledEditorFixture.WORDS}`).join("\n");

    return new ScrolledEditorFixture(await EditorFixture.renderAsync(text));
  }
}
