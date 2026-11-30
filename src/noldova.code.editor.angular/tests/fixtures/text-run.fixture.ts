/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TextRun {
  public readonly text: string;
  public readonly left: number;
  public readonly top: number;
  public readonly height: number;
  public readonly color: string;
  public readonly fontSize: string;
  public readonly fontFamily: string;
  public readonly textDecorationLine: string;

  public constructor(text: string, rect: DOMRect, style: CSSStyleDeclaration) {
    this.text = text;
    this.left = rect.left;
    this.top = rect.top;
    this.height = rect.height;
    this.color = style.color;
    this.fontSize = style.fontSize;
    this.fontFamily = style.fontFamily;
    this.textDecorationLine = style.textDecorationLine;
  }

  public static runsOf(host: HTMLElement): readonly TextRun[] {
    const runs: TextRun[] = [];
    const walker: TreeWalker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    for (let node: Node | null = walker.nextNode(); !Object.isNull(node); node = walker.nextNode()) {
      const parent: HTMLElement | null = node.parentElement;
      const text: string = node.textContent ?? "";
      if (Object.isNull(parent) || text.trim() === "" || !parent.checkVisibility({ visibilityProperty: true }))
        continue;
      const range: Range = document.createRange();
      range.selectNodeContents(node);
      runs.push(new TextRun(text, range.getBoundingClientRect(), getComputedStyle(parent)));
    }

    return runs;
  }
}
