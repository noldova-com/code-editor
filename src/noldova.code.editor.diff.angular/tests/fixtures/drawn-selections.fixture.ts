/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { PageStyle } from "./page-style.fixture.ts";

// A pane's drawn selections, each as its row and the columns its edges stand at; an edge one character past the text, where a line break ends, is "+", and one anywhere else "?".
export class DrawnSelections {
  public static of(pane: HTMLElement): readonly string[] {
    const lines: readonly HTMLElement[] = [...pane.querySelectorAll<HTMLElement>(".nol-code-editor-line")];

    return [...pane.querySelectorAll<HTMLElement>(".nol-code-editor-selection")].map(t => {
      const box: DOMRect = t.getBoundingClientRect();
      const row: number = lines.findIndex(line => Math.abs(line.getBoundingClientRect().top - box.top) < 1);
      const lefts: readonly number[] = DrawnSelections.leftsOf(lines[row] ?? pane);
      const end: number = lefts.length - 1;
      const edges: readonly number[] = [...lefts, ...lefts.slice(-1).map(t => t + (t - (lefts[0] ?? t)) / end)];
      const columnOf = (x: number): number | string => {
        const column: number = edges.findIndex(edge => Math.abs(PageStyle.rem(edge - x)) < 0.02);

        return column < 0 ? "?" : column > end ? "+" : column;
      };

      return `${row}:${columnOf(box.left)}-${columnOf(box.right)}`;
    });
  }

  // Where each column of a line starts, and its end.
  private static leftsOf(line: HTMLElement): readonly number[] {
    const walker: TreeWalker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    const boxes: DOMRect[] = [];
    for (let node: Node | null = walker.nextNode(); !Object.isNull(node); node = walker.nextNode())
      for (let column: number = 0; column < (node.textContent ?? "").length; column++) {
        const range: Range = document.createRange();
        range.setStart(node, column);
        range.setEnd(node, column + 1);
        boxes.push(range.getBoundingClientRect());
      }

    return [...boxes.map(t => t.left), ...boxes.slice(-1).map(t => t.right)];
  }
}
