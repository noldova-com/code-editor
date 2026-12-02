/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IPageScheduler } from "@noldova/code.editor.textmate/interfaces/i-page-scheduler.js";

// Stands in for the page's frames, idle periods and clock, so a test draws each frame, runs each idle period and sets the time itself.
export class PageFake implements IPageScheduler {
  public readonly cancelledFrames: number[] = [];
  public readonly cancelledIdles: number[] = [];
  public readonly performance: { now(): number } = { now: () => this.now() };
  public idleRequests: number = 0;
  public frameRequests: number = 0;
  public now: () => number = () => 0;
  private readonly frames: Map<number, FrameRequestCallback> = new Map<number, FrameRequestCallback>();
  private idle: PromiseWithResolvers<IdleRequestCallback> = Promise.withResolvers<IdleRequestCallback>();

  public static deadline(timeRemaining: () => number): IdleDeadline {
    return { didTimeout: false, timeRemaining };
  }

  public requestAnimationFrame(callback: FrameRequestCallback): number {
    this.frames.set(++this.frameRequests, callback);

    return this.frameRequests;
  }

  public cancelAnimationFrame(request: number): void {
    this.frames.delete(request);
    this.cancelledFrames.push(request);
  }

  public requestIdleCallback(callback: IdleRequestCallback): number {
    this.idle.resolve(callback);

    return ++this.idleRequests;
  }

  public cancelIdleCallback(request: number): void {
    this.cancelledIdles.push(request);
  }

  public drawFrame(): void {
    const frames: FrameRequestCallback[] = [...this.frames.values()];
    this.frames.clear();
    for (const frame of frames)
      frame(0);
  }

  // The idle period asked for next, once it is asked for.
  public async nextIdleAsync(): Promise<IdleRequestCallback> {
    const idle: IdleRequestCallback = await this.idle.promise;
    this.idle = Promise.withResolvers<IdleRequestCallback>();

    return idle;
  }

  // Runs each idle period asked for with the given deadline until the work ends.
  public async idleUntilAsync(work: Promise<void>, deadline: IdleDeadline): Promise<void> {
    const ended: Promise<null> = work.then(() => null);
    for (let idle: IdleRequestCallback | null = await Promise.race([this.nextIdleAsync(), ended]); !Object.isNull(idle);
      idle = await Promise.race([this.nextIdleAsync(), ended]))
      idle(deadline);
  }
}
