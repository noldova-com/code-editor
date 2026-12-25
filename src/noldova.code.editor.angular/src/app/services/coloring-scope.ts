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

@Injectable()
export class ColoringScope {
  private readonly views: WritableSignal<IReadOnlyList<Signal<boolean>>> = signal<IReadOnlyList<Signal<boolean>>>(new List<Signal<boolean>>());
  public readonly isColoring: Signal<boolean> = computed(() => this.views().any(t => t()));

  // Views join while a template is drawn, which must not read what it writes here.
  public join(isColoring: Signal<boolean>): () => void {
    untracked(() => this.views.update(t => t.append(isColoring).toList()));

    return () => this.views.update(t => t.where(n => n !== isColoring).toList());
  }
}
