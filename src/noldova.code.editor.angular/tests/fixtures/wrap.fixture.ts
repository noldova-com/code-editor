/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { TextPosition } from "@noldova/code.editor";

import { DomWait } from "./dom-wait.fixture.ts";
import { EditorFixture } from "./editor.fixture.ts";
import { PageStyle } from "./page-style.fixture.ts";

export class WrapFixture {
  public static readonly words: string = Array.from({ length: 30 }, (_, i) => `word${i}`).join(" ");
  private readonly view: EditorFixture;

  private constructor(view: EditorFixture) {
    this.view = view;
  }

  public get rows(): readonly HTMLElement[] {
    return this.view.all(".nol-code-editor-line");
  }

  public get texts(): readonly string[] {
    return this.view.texts(".nol-code-editor-line");
  }

  public get numbers(): readonly string[] {
    return this.view.texts(".nol-code-editor-number");
  }

  public get topText(): string {
    const top: number = this.view.scroller.getBoundingClientRect().top;

    return this.rows.find(t => Math.abs(t.getBoundingClientRect().top - top) < 1)?.textContent ?? "";
  }

  public rowsOf(line: number): readonly string[] {
    const first: number = this.numbers.indexOf(String(line + 1));
    const next: number = this.numbers.findIndex((t, i) => i > first && t !== "");

    return this.texts.slice(first, next < 0 ? undefined : next);
  }

  public overflows(): readonly string[] {
    const right: number = this.view.scroller.getBoundingClientRect().left + this.view.scroller.clientWidth;

    return this.rows.filter(t => [...t.children].some(c => c.getBoundingClientRect().right > right)).map(t => t.textContent);
  }

  public unevenRows(): readonly number[] {
    const height: number = this.view.lineBox(0).height;
    const top: number = this.view.lineBox(0).top;

    return this.rows.map((t, i) => PageStyle.rem(t.getBoundingClientRect().top - top - i * height)).filter(t => t !== 0);
  }

  public shapes(selector: string): readonly string[] {
    const lines: DOMRect = this.view.lineBox(0);

    return this.view.all(selector).map(t => {
      const box: DOMRect = t.getBoundingClientRect();
      const row: number = Math.round((box.top - lines.top) / lines.height);

      return `${row}: ${this.columnAt(row, box.left)}-${this.columnAt(row, box.right)}`;
    });
  }

  public caretAt(): string {
    return this.shapes(".nol-code-editor-caret").map(t => t.split("-")[0]).join();
  }

  public press(row: number, x: number): TextPosition {
    const box: DOMRect = this.view.lineBox(row);
    const point: MouseEventInit = { clientX: x, clientY: box.top + box.height / 2, bubbles: true, cancelable: true, button: 0 };
    this.view.scroller.dispatchEvent(new MouseEvent("mousedown", point));
    document.dispatchEvent(new MouseEvent("mouseup", point));

    return this.view.editor.caret();
  }

  public async wrapAsync(wrap: boolean): Promise<void> {
    this.view.fixture.componentRef.setInput("wrap", wrap);
    await this.settledAsync();
  }

  public async resizeAsync(width: string): Promise<void> {
    const shown: string = this.texts.join("\n");
    this.view.host.style.width = width;
    await DomWait.untilAsync("the lines wrap at the new width", () => this.texts.join("\n") !== shown);
    await this.settledAsync();
  }

  public async settledAsync(): Promise<void> {
    await this.view.stableAsync();
    await EditorFixture.nextFrameAsync();
    await this.view.stableAsync();
  }

  private columnAt(row: number, x: number): number {
    const node: ChildNode | null = this.rows[row]?.querySelector("span")?.firstChild ?? null;
    if (!(node instanceof Text))
      return 0;
    const range: Range = document.createRange();
    for (let column: number = 0; column <= node.length; column++) {
      range.setStart(node, column);
      range.setEnd(node, column);
      if (Math.abs(range.getBoundingClientRect().left - x) < 1)
        return column;
    }

    return x > range.getBoundingClientRect().left ? node.length + 1 : -1;
  }

  public static async ofAsync(view: EditorFixture): Promise<WrapFixture> {
    const wrapped: WrapFixture = new WrapFixture(view);
    await wrapped.wrapAsync(true);

    return wrapped;
  }
}
