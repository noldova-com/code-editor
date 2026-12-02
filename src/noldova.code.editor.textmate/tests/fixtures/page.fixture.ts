/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

// Stands in for the page's frames and idle periods on the global scope until restored, so a test draws each frame and runs each idle period itself.
export class PageFake {
  public readonly cancelledFrames: number[] = [];
  public readonly cancelledIdles: number[] = [];
  public idleRequests: number = 0;
  public frameRequests: number = 0;
  private readonly frames: Map<number, FrameRequestCallback> = new Map<number, FrameRequestCallback>();
  private readonly requestFrame: typeof requestAnimationFrame = globalThis.requestAnimationFrame;
  private readonly cancelFrame: typeof cancelAnimationFrame = globalThis.cancelAnimationFrame;
  private readonly requestIdle: typeof requestIdleCallback = globalThis.requestIdleCallback;
  private readonly cancelIdle: typeof cancelIdleCallback = globalThis.cancelIdleCallback;
  private idle: PromiseWithResolvers<IdleRequestCallback> = Promise.withResolvers<IdleRequestCallback>();

  public constructor() {
    globalThis.requestAnimationFrame = (callback: FrameRequestCallback): number => {
      this.frames.set(++this.frameRequests, callback);

      return this.frameRequests;
    };
    globalThis.cancelAnimationFrame = (request: number): void => {
      this.frames.delete(request);
      this.cancelledFrames.push(request);
    };
    globalThis.requestIdleCallback = (callback: IdleRequestCallback): number => {
      this.idle.resolve(callback);

      return ++this.idleRequests;
    };
    globalThis.cancelIdleCallback = (request: number): void => {
      this.cancelledIdles.push(request);
    };
  }

  public static deadline(timeRemaining: () => number): IdleDeadline {
    return { didTimeout: false, timeRemaining };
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

  public restore(): void {
    globalThis.requestAnimationFrame = this.requestFrame;
    globalThis.cancelAnimationFrame = this.cancelFrame;
    globalThis.requestIdleCallback = this.requestIdle;
    globalThis.cancelIdleCallback = this.cancelIdle;
  }
}
