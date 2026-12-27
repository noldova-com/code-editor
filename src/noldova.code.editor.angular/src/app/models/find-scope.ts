/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { computed, signal, type Signal, type WritableSignal } from "@angular/core";
import { SearchScope, type TextDocument, type TextRange, type TextSelection } from "@noldova/code.editor";
import { type IReadOnlyList, List } from "@noldova/context.collections";

import { Resources } from "../../resources.ts";
import { CodeSearch } from "./code-search.ts";

// The text a search is kept to. A search selects each match it goes to, so the selection the person made is kept from before its first move.
export class FindScope implements Disposable {
  private readonly chosen: WritableSignal<SearchScope | null> = signal<SearchScope | null>(null);
  private readonly pressed: WritableSignal<boolean> = signal<boolean>(false);
  private readonly found: WritableSignal<IReadOnlyList<TextSelection> | null> = signal<IReadOnlyList<TextSelection> | null>(null);

  public readonly isOn: Signal<boolean> = this.pressed.asReadonly();
  public readonly current: Signal<SearchScope | null> = computed(() => this.pressed() ? this.chosen() : null);

  public isOffered(document: TextDocument, selections: IReadOnlyList<TextSelection>): boolean {
    if (this.pressed())
      return true;

    return selections === this.found() ? !Object.isNull(this.chosen()) : FindScope.isMoreThanAWord(document, selections);
  }

  public keep(document: TextDocument, selections: IReadOnlyList<TextSelection>): void {
    if (this.pressed() || selections === this.found())
      return;
    this.choose(FindScope.isMoreThanAWord(document, selections)
      ? new SearchScope(document, new List<TextRange>(selections.select(t => CodeSearch.rangeOf(t)))) : null);
  }

  public moved(selections: IReadOnlyList<TextSelection>): void {
    this.found.set(selections);
  }

  // What moves or replaces the search's own match without the person, as an edit in another view, doesn't make it their selection.
  public followed(before: IReadOnlyList<TextSelection>, after: IReadOnlyList<TextSelection>): void {
    if (before === this.found())
      this.moved(after);
  }

  public toggle(document: TextDocument, selections: IReadOnlyList<TextSelection>): void {
    this.keep(document, selections);
    this.pressed.update(t => !t);
  }

  public [Symbol.dispose](): void {
    this.pressed.set(false);
    this.found.set(null);
    this.choose(null);
  }

  private choose(scope: SearchScope | null): void {
    this.chosen()?.[Symbol.dispose]();
    this.chosen.set(scope);
  }

  private static isMoreThanAWord(document: TextDocument, selections: IReadOnlyList<TextSelection>): boolean {
    return selections.any(t => t.anchor.line !== t.head.line || !Resources.wordPattern.test(document.textIn(CodeSearch.rangeOf(t))));
  }
}
