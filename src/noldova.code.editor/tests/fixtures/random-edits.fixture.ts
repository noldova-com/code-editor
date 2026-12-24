/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IReadOnlyList, List } from "@noldova/context.collections";

import { type TextDocument, TextEdit, TextRange } from "@noldova/code.editor";

import { SeededRandom } from "./seeded-random.fixture.js";

export class RandomEdits {
  private static readonly TEXTS: readonly string[] = ["", "foo", "x (", ")", "\n", "foo\nfoo", "a\n(\nfoo)\n"];
  private static readonly GAPS: readonly number[] = [5, 401, 9001];

  private readonly random: SeededRandom;

  public constructor(seed: number) {
    this.random = new SeededRandom(seed);
  }

  public number(limit: number): number {
    return this.random.next(limit);
  }

  public in(document: TextDocument): IReadOnlyList<TextEdit> {
    const edits: List<TextEdit> = new List<TextEdit>();
    const gap: number = RandomEdits.GAPS[this.random.next(RandomEdits.GAPS.length)] ?? 1;
    const count: number = 1 + this.random.next(31);
    let start: number = this.random.next(document.length + 1);
    while (edits.count() < count && start <= document.length) {
      const end: number = Math.min(document.length, start + this.random.next(this.random.next(5) === 0 ? 3001 : 7));
      edits.add(new TextEdit(new TextRange(document.positionAt(start), document.positionAt(end)), RandomEdits.TEXTS[this.random.next(RandomEdits.TEXTS.length)] ?? ""));
      start = end + this.random.next(gap);
    }

    return edits;
  }

  public offsetIn(document: TextDocument): number {
    return this.random.next(document.length + 1);
  }

  // Where a caret at the offset stands after the edits: at the end of the new text when an edit took the character after it, else moved with the text.
  public static mapped(document: TextDocument, edits: IReadOnlyList<TextEdit>, offset: number): number {
    let delta: number = 0;
    for (const { range, text } of edits) {
      const start: number = document.offsetAt(range.start);
      const end: number = document.offsetAt(range.end);
      if (start > offset)
        break;
      if (offset < end)
        return start + delta + text.length;
      delta += text.length - (end - start);
    }

    return offset + delta;
  }

  public static applied(document: TextDocument, edits: IReadOnlyList<TextEdit>): string {
    return [...edits].reduceRight((text, t) => text.slice(0, document.offsetAt(t.range.start)) + t.text + text.slice(document.offsetAt(t.range.end)), document.text());
  }
}
