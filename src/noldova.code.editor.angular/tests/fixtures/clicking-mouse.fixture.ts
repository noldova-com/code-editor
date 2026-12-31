/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { cdp } from "vitest/browser";

import type { EditorFixture } from "./editor.fixture.ts";

// A mouse whose clicks the browser counts as it does a person's, over a view whose lines are each one run of text.
export class ClickingMouse {
  private readonly view: EditorFixture;
  private point: DOMPoint = new DOMPoint();

  public constructor(view: EditorFixture) {
    this.view = view;
  }

  // Clicks a character as often as told and holds the button of the last click. `within` is how far into the character the pointer is, from 0 to 1.
  public async pressAsync(row: number, column: number, clicks: number, held: { readonly shift?: boolean; readonly alt?: boolean } = {}, within: number = 0.5): Promise<void> {
    this.point = this.pointAt(row, column, within);
    await this.sendAsync("mouseMoved", 0);
    await this.againAsync(1, clicks, held);
  }

  // Goes on with the clicks from the one to the other where the pointer is, though the view may have moved under it.
  public async againAsync(from: number, to: number, held: { readonly shift?: boolean; readonly alt?: boolean } = {}): Promise<void> {
    const modifiers: number = (held.alt === true ? 1 : 0) + (held.shift === true ? 8 : 0);
    for (let click: number = from; click <= to; click++) {
      if (click > from)
        await this.sendAsync("mouseReleased", click - 1, modifiers);
      await this.sendAsync("mousePressed", click, modifiers);
    }
    await this.view.stableAsync();
  }

  public async dragAsync(row: number, column: number): Promise<void> {
    this.point = this.pointAt(row, column, 0.5);
    await this.sendAsync("mouseMoved", 0, 0, 1);
    await this.view.stableAsync();
  }

  public async nudgeAsync(pixels: number): Promise<void> {
    this.point = new DOMPoint(this.point.x + pixels, this.point.y);
    await this.sendAsync("mouseMoved", 0, 0, 1);
    await this.view.stableAsync();
  }

  public async releaseAsync(clicks: number = 1): Promise<void> {
    await this.sendAsync("mouseReleased", clicks);
    await this.view.stableAsync();
  }

  public async clickAsync(row: number, column: number, clicks: number, held: { readonly shift?: boolean; readonly alt?: boolean } = {}, within: number = 0.5): Promise<void> {
    await this.pressAsync(row, column, clicks, held, within);
    await this.releaseAsync(clicks);
  }

  // Past a line's end, and on a row with no text, there is no character to stand in, so the pointer stands a little after the end.
  private pointAt(row: number, column: number, within: number): DOMPoint {
    const line: DOMRect = this.view.lineBox(row);
    const { length }: string = this.view.texts(".nol-code-editor-line")[row] ?? "";
    const left: number = length === 0 ? line.left : this.view.columnLeft(row, column);

    return new DOMPoint(column >= length ? left + line.height : left + (this.view.columnLeft(row, column + 1) - left) * within, line.top + line.height / 2);
  }

  private async sendAsync(type: "mouseMoved" | "mousePressed" | "mouseReleased", clickCount: number, modifiers: number = 0, buttons: number = type === "mousePressed" ? 1 : 0): Promise<void> {
    const outer: DOMRect = window.frameElement?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const scale: number = outer.width / window.innerWidth;
    await cdp().send("Input.dispatchMouseEvent", { type, x: outer.left + this.point.x * scale, y: outer.top + this.point.y * scale, modifiers, clickCount, buttons,
      button: type === "mouseMoved" ? "none" : "left" });
  }
}
