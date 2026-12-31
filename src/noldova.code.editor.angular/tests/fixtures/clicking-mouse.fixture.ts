/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {} from "@vitest/browser-playwright";
import "@noldova/context.core";
import { cdp } from "vitest/browser";

import type { EditorFixture } from "./editor.fixture.ts";

// A mouse whose clicks the browser counts as it does a person's, over a view whose lines are each one run of text.
export class ClickingMouse {
  private readonly view: EditorFixture;

  public constructor(view: EditorFixture) {
    this.view = view;
  }

  // Clicks a character as often as told and holds the button of the last click. `within` is how far into the character the pointer is, from 0 to 1.
  public async pressAsync(row: number, column: number, clicks: number, held: { readonly shift?: boolean; readonly alt?: boolean } = {}, within: number = 0.5): Promise<void> {
    const modifiers: number = (held.alt === true ? 1 : 0) + (held.shift === true ? 8 : 0);
    await this.sendAsync("mouseMoved", row, column, within, modifiers, 0);
    for (let click: number = 1; click <= clicks; click++) {
      if (click > 1)
        await this.sendAsync("mouseReleased", row, column, within, modifiers, click - 1);
      await this.sendAsync("mousePressed", row, column, within, modifiers, click);
    }
    await this.view.stableAsync();
  }

  public async dragAsync(row: number, column: number): Promise<void> {
    await this.sendAsync("mouseMoved", row, column, 0.5, 0, 0, 1);
    await this.view.stableAsync();
  }

  public async releaseAsync(row: number, column: number): Promise<void> {
    await this.sendAsync("mouseReleased", row, column, 0.5, 0, 1);
    await this.view.stableAsync();
  }

  public async clickAsync(row: number, column: number, clicks: number, held: { readonly shift?: boolean; readonly alt?: boolean } = {}, within: number = 0.5): Promise<void> {
    await this.pressAsync(row, column, clicks, held, within);
    await this.releaseAsync(row, column);
  }

  private async sendAsync(type: "mouseMoved" | "mousePressed" | "mouseReleased", row: number, column: number, within: number, modifiers: number, clickCount: number,
    buttons: number = type === "mousePressed" ? 1 : 0): Promise<void> {
    const left: number = this.view.columnLeft(row, column);
    const line: DOMRect = this.view.lineBox(row);
    const outer: DOMRect = window.frameElement?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const scale: number = outer.width / window.innerWidth;
    // Past a line's end there is no next character to stand between, so the pointer stands a little after the end.
    const isPast: boolean = column >= (this.view.texts(".nol-code-editor-line")[row] ?? "").length;
    const x: number = isPast ? left + line.height : left + (this.view.columnLeft(row, column + 1) - left) * within;
    await cdp().send("Input.dispatchMouseEvent", { type, x: outer.left + x * scale, y: outer.top + (line.top + line.height / 2) * scale, modifiers, clickCount, buttons,
      button: type === "mouseMoved" ? "none" : "left" });
  }
}
