/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { onTestFinished } from "vitest";

import { DiffSelectors } from "./diff-selectors.fixture.ts";

export class SeenFrames {
  private static readonly LAST: number = 3;
  private static readonly EMPTY: string = "an empty frame";
  public static readonly SEPARATOR: string = " | ";
  private readonly seen: string[] = [];
  private readonly painted: MessageChannel = new MessageChannel();
  private readonly enough: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private left: number = Number.POSITIVE_INFINITY;
  private isOver: boolean = false;

  public constructor() {
    this.painted.port1.onmessage = (): void => {
      const panes: readonly HTMLElement[] = [...document.querySelectorAll<HTMLElement>(DiffSelectors.pane)];
      if (panes.length > 0)
        this.seen.push(panes.map(t => SeenFrames.topOf(t)).join(SeenFrames.SEPARATOR));
      this.left--;
      if (this.left <= 0)
        this.enough.resolve();
    };
    const watch: () => void = () => {
      if (this.isOver)
        return;
      this.painted.port2.postMessage(null);
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    onTestFinished(() => this.stop());
  }

  public async endAsync(): Promise<readonly string[]> {
    this.left = SeenFrames.LAST;
    await this.enough.promise;
    this.stop();

    return [...new Set(this.seen)];
  }

  private stop(): void {
    this.isOver = true;
    this.painted.port1.close();
  }

  private static topOf(pane: HTMLElement): string {
    const top: number = pane.querySelector<HTMLElement>(DiffSelectors.scroller)?.getBoundingClientRect().top ?? Number.NaN;
    const line: HTMLElement | undefined = [...pane.querySelectorAll<HTMLElement>(DiffSelectors.line)].find(t => Math.abs(t.getBoundingClientRect().top - top) < 1);

    return line?.textContent.split(" ").slice(0, 2).join(" ") ?? SeenFrames.EMPTY;
  }
}
