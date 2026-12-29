/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Required } from "@noldova/code.editor";
import type { IReadOnlyList } from "@noldova/context.collections";

import type { ICodeDecorations } from "../../interfaces/i-code-decorations.ts";
import { CodeBlock } from "./code-block.ts";
import type { CodeFold } from "./code-fold.ts";
import type { FoldTails } from "./fold-tails.ts";
import { CodeEmbeddedLines } from "../rows/code-embedded-lines.ts";
import type { CodeInsertedRows } from "../rows/code-inserted-rows.ts";
import type { InsertedRows } from "../rows/inserted-rows.ts";
import type { LineWraps } from "../rows/line-wraps.ts";
import { WrappedEmbeddedLines } from "../rows/wrapped-embedded-lines.ts";

export class CodeBlocks {
  public static readonly noRows: ReadonlyMap<number, number> = new Map<number, number>();
  public readonly blocks: readonly CodeBlock[];
  public readonly largestNumber: number;
  // The headed folds whose mark and closing line stand on a row below the line that heads them.
  public readonly lowered: ReadonlySet<CodeFold>;

  public constructor(lineCount: number, layers: IReadOnlyList<ICodeDecorations>, folds: IReadOnlyList<CodeFold>, wraps: LineWraps | null = null,
    leastRows: ReadonlyMap<number, number> = CodeBlocks.noRows, tails: FoldTails | null = null) {
    const collapsed: readonly CodeBlock[] = CodeBlocks.collapsedOf(lineCount, folds, tails);
    const given: readonly CodeInsertedRows[] = layers.selectMany(t => t.rows)
      .where(t => t.rowCount > 0 && t.beforeLine <= lineCount && !collapsed.some(u => t.beforeLine > u.line && t.beforeLine < u.line + u.hidden)).toArray();
    const rows: readonly InsertedRows[] = Object.isNull(wraps) ? given
      : given.map(t => t instanceof CodeEmbeddedLines ? new WrappedEmbeddedLines(t, wraps.breaker) : t);
    const inserted: readonly CodeBlock[] = rows.map(t => new CodeBlock(t.beforeLine, t.rowCount, 0, t, null));
    this.blocks = [...collapsed, ...inserted, ...CodeBlocks.tallLinesOf(lineCount, collapsed, wraps, leastRows)].sort((a, b) => a.line - b.line || a.hidden - b.hidden);
    this.lowered = new Set<CodeFold>(collapsed.filter(t => t.isLowered).map(t => Required.value(t.fold)));
    this.largestNumber = rows.reduce((a, t) => Math.max(a, t.largestNumber),
      layers.aggregate(lineCount, (a, t) => Math.max(a, t.numbering?.largest ?? 0)));
  }

  private static tallLinesOf(lineCount: number, collapsed: readonly CodeBlock[], wraps: LineWraps | null,
    leastRows: ReadonlyMap<number, number>): readonly CodeBlock[] {
    const lines: readonly number[] = [...leastRows.keys()].sort((a, b) => a - b);
    const tall: CodeBlock[] = [];
    let at: number = 0;
    for (const line of lines) {
      while (at < collapsed.length && Required.at(collapsed, at).line + Required.at(collapsed, at).hidden <= line)
        at++;
      const rows: number = Required.value(leastRows.get(line));
      if (line < lineCount && rows > (wraps?.startsOf(line).length ?? 1) && (at === collapsed.length || Required.at(collapsed, at).line > line))
        tall.push(new CodeBlock(line, rows, 1, null, null));
    }

    return tall;
  }

  private static collapsedOf(lineCount: number, folds: IReadOnlyList<CodeFold>, tails: FoldTails | null): readonly CodeBlock[] {
    const kept: CodeBlock[] = [];
    let end: number = 0;
    for (const fold of folds.where(t => t.collapsed && t.startLine < lineCount).toArray().sort((a, b) => a.startLine - b.startLine)) {
      const hidden: number = Math.min(fold.lineCount, lineCount - fold.startLine);
      if (hidden === 0 || fold.startLine < end)
        continue;
      // A line that an earlier fold hides shows nothing of the fold it heads. The row below a heading line stands before the rows inserted there.
      if (fold.toggleLine >= end && tails?.needsRow(fold) === true)
        kept.push(new CodeBlock(fold.startLine, 1, 0, null, fold));
      kept.push(new CodeBlock(fold.startLine, fold.headed ? 0 : 1, hidden, null, fold));
      end = fold.startLine + hidden;
    }

    return kept;
  }
}
