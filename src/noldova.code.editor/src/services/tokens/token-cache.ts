/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type IReadOnlyList, List } from "@noldova/context.collections";

import type { ILineTokenizer } from "../../interfaces/tokens/i-line-tokenizer.js";
import type { ITokenizerState } from "../../interfaces/tokens/i-tokenizer-state.js";
import type { LineToken } from "../../models/tokens/line-token.js";
import { LineTokens } from "../../models/tokens/line-tokens.js";
import { StaleState } from "../../models/tokens/stale-state.js";
import type { ChangedLines } from "../../models/text/changed-lines.js";
import type { TextChange } from "../../models/text/text-change.js";
import type { TextDocument } from "../../models/text/text-document.js";
import { Resources } from "../../resources.js";
import { LineResults } from "../line-results.js";
import { Required } from "../required.js";

export class TokenCache implements Disposable {
  private static readonly UNTOKENIZED: LineTokens = new LineTokens(new List<LineToken>(), new StaleState());

  private readonly document: TextDocument;
  private readonly tokenizer: ILineTokenizer;
  private readonly stop: () => void;
  private readonly results: LineResults<LineTokens>;
  private readonly provisional: Map<number, LineTokens> = new Map<number, LineTokens>();
  private validLines: number = 0;

  public constructor(document: TextDocument, tokenizer: ILineTokenizer) {
    this.document = document;
    this.tokenizer = tokenizer;
    this.results = new LineResults<LineTokens>(document.lineCount, TokenCache.UNTOKENIZED, true);
    this.stop = document.onChange(t => this.follow(t));
  }

  public get validLineCount(): number {
    return this.validLines;
  }

  public tokensOf(line: number): LineTokens {
    if (this.isFar(line))
      return this.provisionalOf(line);
    while (this.validLines <= line)
      this.tokenizeNext();

    return this.results.items.get(line);
  }

  public advance(hasTime: () => boolean, endLine: number = Number.POSITIVE_INFINITY): boolean {
    const end: number = Math.min(endLine, this.results.items.count());
    while (this.validLines < end) {
      this.tokenizeNext();
      if (!hasTime())
        break;
    }

    return this.validLines < end;
  }

  public prepare(lines: IReadOnlyList<number>, hasTime: () => boolean): boolean {
    const count: number = this.results.items.count();
    let isWorking: boolean = false;
    for (const line of lines.where(t => t < count))
      while (this.validLines <= line && !(this.isFar(line) && this.provisional.has(line))) {
        if (isWorking && !hasTime())
          return true;
        isWorking = true;
        if (this.isFar(line))
          this.provisionalOf(line);
        else
          this.tokenizeNext();
      }

    return false;
  }

  public [Symbol.dispose](): void {
    this.stop();
  }

  private isFar(line: number): boolean {
    return line - this.validLines >= Resources.provisionalLines;
  }

  private provisionalOf(line: number): LineTokens {
    const known: LineTokens | undefined = this.provisional.get(line);
    if (!Object.isUndefined(known))
      return known;
    const before: LineTokens | undefined = this.provisional.get(line - 1);
    let state: ITokenizerState = Object.isUndefined(before) ? this.tokenizer.initialState : before.endState;
    if (Object.isUndefined(before))
      for (const at of this.outerLinesOf(line))
        state = this.tokenizer.tokenizeLine(this.document.lineText(at), state).endState;
    const tokens: LineTokens = this.tokenizer.tokenizeLine(this.document.lineText(line), state);
    this.provisional.set(line, tokens);

    return tokens;
  }

  private outerLinesOf(line: number): readonly number[] {
    const lines: number[] = [];
    let indent: number = TokenCache.indentOf(this.document.lineText(line));
    for (let at: number = line - 1; at >= line - Resources.provisionalLines && indent > 0; at--) {
      const outer: number = TokenCache.indentOf(this.document.lineText(at));
      if (outer < indent) {
        lines.push(at);
        indent = outer;
      }
    }

    return lines.toReversed();
  }

  private static indentOf(text: string): number {
    const trimmed: string = text.trimStart();

    return String.isNullOrEmpty(trimmed) ? Number.POSITIVE_INFINITY : text.length - trimmed.length;
  }

  private tokenizeNext(): void {
    const line: number = this.validLines;
    const old: LineTokens = this.results.items.get(line);
    const state: ITokenizerState = line === 0 ? this.tokenizer.initialState : this.results.items.get(line - 1).endState;
    const tokens: LineTokens = this.tokenizer.tokenizeLine(this.document.lineText(line), state);
    this.results.items.set(line, tokens);
    this.provisional.delete(line);
    this.validLines++;
    this.results.markRead(line);
    if (!old.endState.equals(tokens.endState))
      return;
    this.validLines = this.results.firstUnread;
    for (const known of this.provisional.keys())
      if (known < this.validLines)
        this.provisional.delete(known);
  }

  // The line a new state has reached so far is still to be read, also when the edited lines settle before it.
  private follow(change: TextChange): void {
    this.results.markUnread(this.validLines);
    const regions: readonly ChangedLines[] = this.results.follow(change);
    this.provisional.clear();
    this.validLines = Math.min(this.validLines, Required.at(regions, 0).start);
  }
}
