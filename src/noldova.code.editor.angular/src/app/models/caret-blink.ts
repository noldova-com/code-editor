/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { signal, type Signal, type WritableSignal } from "@angular/core";

import { Resources } from "../../resources.ts";

export class CaretBlink implements Disposable {
  private readonly visible: WritableSignal<boolean> = signal<boolean>(true);
  private readonly reducedMotion: MediaQueryList;
  private timer: ReturnType<typeof setTimeout> | null = null;

  public constructor(view: Window) {
    this.reducedMotion = view.matchMedia(Resources.reducedMotionQuery);
  }

  public get shown(): Signal<boolean> {
    return this.visible.asReadonly();
  }

  public restart(): void {
    this.stop();
    if (!this.reducedMotion.matches)
      this.schedule();
  }

  public stop(): void {
    if (!Object.isNull(this.timer))
      clearTimeout(this.timer);
    this.timer = null;
    this.visible.set(true);
  }

  public [Symbol.dispose](): void {
    this.stop();
  }

  private schedule(): void {
    this.timer = setTimeout(() => {
      this.visible.update(t => !t);
      this.schedule();
    }, Resources.caretBlinkMilliseconds);
  }
}
