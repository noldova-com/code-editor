/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources.js";
import { LineChunk } from "./line-chunk.js";
import { LineSplit } from "./line-split.js";

// A text as the lines that end in it, in chunks a document can take as they are, and the text after the last break.
export class LineRun {
  public readonly chunks: readonly LineChunk[];
  public readonly tail: string;
  public readonly lineBreaks: number;
  public readonly length: number;

  public constructor(chunks: readonly LineChunk[], tail: string) {
    this.chunks = chunks;
    this.tail = tail;
    this.lineBreaks = chunks.reduce((count, chunk) => count + chunk.lineCount, 0);
    this.length = chunks.reduce((length, chunk) => length + chunk.length, tail.length);
  }

  public static of(content: string | LineRun): LineRun {
    if (content instanceof LineRun)
      return content;
    const split: LineSplit = LineSplit.of(content);
    const breaks: number = split.texts.count() - 1;
    const chunks: LineChunk[] = [];
    let texts: string[] = [];
    let endings: string[] = [];
    for (let line = 0; line < breaks; line++) {
      texts.push(split.texts.get(line));
      endings.push(split.endings.get(line));
      if (texts.length < Resources.chunkLines && line < breaks - 1)
        continue;
      chunks.push(LineChunk.ofLines(texts, endings));
      texts = [];
      endings = [];
    }

    return new LineRun(chunks, split.texts.get(breaks));
  }

  public static textOf(content: string | LineRun): string {
    return content instanceof LineRun ? content.chunks.reduce((text, chunk) => text + chunk.text(), String.empty) + content.tail : content;
  }
}
