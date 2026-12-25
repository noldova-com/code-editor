/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DiffFixture } from "./diff.fixture.ts";
import { DiffSelectors } from "./diff-selectors.fixture.ts";

// Notes how both sides look after each drawing: the last document's picture, plain, or colored. Every frame shows one of these drawings.
export class PaneColors {
  public static readonly last: string = "last";
  public static readonly plain: string = "plain";
  public static readonly colored: string = "colored";
  public readonly seen: (readonly string[])[] = [];
  private readonly view: DiffFixture;
  private readonly observer: MutationObserver;

  public constructor(view: DiffFixture) {
    this.view = view;
    this.observer = new MutationObserver(() => this.seen.push(this.now()));
    this.observer.observe(view.host, { subtree: true, childList: true, attributes: true, characterData: true });
  }

  public now(): readonly string[] {
    return [0, 1].map(t => this.lookOf(this.view.pane(t)));
  }

  public halves(): readonly (readonly string[])[] {
    return this.seen.filter(([original, modified]) => original !== modified);
  }

  public stop(): void {
    this.observer.disconnect();
  }

  private lookOf(pane: HTMLElement): string {
    if (this.view.all(pane, `${DiffSelectors.scroller}[inert]`).length > 0)
      return PaneColors.last;

    return this.view.all(pane, DiffSelectors.keywordToken).length > 0 ? PaneColors.colored : PaneColors.plain;
  }
}
