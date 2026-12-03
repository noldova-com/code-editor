/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The page's frames, idle periods and clock, which a background warm-up gives way to; the page itself, `globalThis`, by default. A page that draws
// no frames or can't tell when it is idle leaves those functions out.
export interface IPageScheduler {
  readonly performance: Pick<Performance, "now">;
  readonly requestAnimationFrame?: ((callback: FrameRequestCallback) => number) | undefined;
  readonly cancelAnimationFrame?: ((request: number) => void) | undefined;
  readonly requestIdleCallback?: ((callback: IdleRequestCallback) => number) | undefined;
  readonly cancelIdleCallback?: ((request: number) => void) | undefined;
}
