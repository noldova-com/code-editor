/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";

import { computed, Injectable, signal, type Signal, untracked, type WritableSignal } from "@angular/core";
import { type IReadOnlyList, List } from "@noldova/context.collections";

import { ColoringView } from "../models/coloring-view.ts";

@Injectable()
export class ColoringScope {
  private readonly views: WritableSignal<IReadOnlyList<ColoringView>> = signal<IReadOnlyList<ColoringView>>(new List<ColoringView>());
  public readonly isColoring: Signal<boolean> = computed(() => this.views().any(t => t.isColoring()));

  // Views join while a template is drawn, which must not read what it writes here.
  public join(isColoring: Signal<boolean>, release: (() => void) | null = null): () => void {
    const view: ColoringView = new ColoringView(isColoring, release);
    untracked(() => this.views.update(t => t.append(view).toList()));

    return () => this.views.update(t => t.where(n => n !== view).toList());
  }

  public release(): void {
    for (const view of untracked(this.views))
      view.release?.();
  }
}
