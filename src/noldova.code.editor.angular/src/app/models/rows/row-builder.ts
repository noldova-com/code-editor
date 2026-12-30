/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { LineSegment, type LineToken, Required, type TextDocument, TextPosition, type TokenCache, TokenSegments } from "@noldova/code.editor";
import { type IReadOnlyList, List } from "@noldova/context.collections";

import { Resources } from "../../../resources.ts";
import { CodeRowKind } from "../../enums/code-row-kind.ts";
import type { ICodeDecorations } from "../../interfaces/i-code-decorations.ts";
import type { ICodeNumbering } from "../../interfaces/i-code-numbering.ts";
import type { CodeBar } from "../decorations/code-bar.ts";
import type { CodeBlock } from "../folding/code-block.ts";
import type { CodeEmbeddedLines } from "./code-embedded-lines.ts";
import type { CodeFold } from "../folding/code-fold.ts";
import { CodeTail } from "../folding/code-tail.ts";
import { FoldTails } from "../folding/fold-tails.ts";
import type { CodeGutterActions } from "../decorations/code-gutter-actions.ts";
import { CodeGutterMarker } from "../decorations/code-gutter-marker.ts";
import { CodeRow } from "./code-row.ts";
import type { CodeSpacer } from "./code-spacer.ts";
import type { InsertedRows } from "./inserted-rows.ts";
import { LayerLines } from "./layer-lines.ts";
import type { LayoutRow } from "./layout-row.ts";
import { LineBreaker } from "./line-breaker.ts";
import type { LineWraps } from "./line-wraps.ts";
import { RowPiece } from "./row-piece.ts";
import { RowSpan } from "./row-span.ts";

export class RowBuilder {
  private static readonly NO_TOKENS: IReadOnlyList<LineToken> = new List<LineToken>();
  private static readonly NO_SEGMENTS: IReadOnlyList<LineSegment> = new List<LineSegment>();
  private static readonly NONE_LOWERED: ReadonlySet<CodeFold> = new Set<CodeFold>();
  private readonly document: TextDocument;
  private readonly cache: TokenCache | null;
  private readonly layers: IReadOnlyList<ICodeDecorations>;
  private readonly folds: ReadonlyMap<number, CodeFold>;
  private readonly wraps: LineWraps | null;
  private readonly isPlain: boolean;
  private readonly lowered: ReadonlySet<CodeFold>;
  private readonly numbering: ICodeNumbering | null;

  // Plain rows show their text without its tokens, for a view whose lines aren't tokenized yet.
  public constructor(document: TextDocument, cache: TokenCache | null, layers: IReadOnlyList<ICodeDecorations>, folds: ReadonlyMap<number, CodeFold>,
    wraps: LineWraps | null = null, isPlain: boolean = false, lowered: ReadonlySet<CodeFold> = RowBuilder.NONE_LOWERED) {
    this.document = document;
    this.cache = cache;
    this.layers = layers;
    this.folds = folds;
    this.wraps = wraps;
    this.isPlain = isPlain;
    this.lowered = lowered;
    this.numbering = layers.lastOrDefault(t => !Object.isNull(t.numbering))?.numbering ?? null;
  }

  public rowsOf(items: readonly LayoutRow[]): readonly CodeRow[] {
    const lines: readonly number[] = items.filter(t => Object.isNull(t.block)).map(t => t.line);
    const start: number = Math.min(...lines);
    const end: number = Math.max(...lines) + 1;
    const found: readonly LayerLines[] = Array.from(this.layers, t => new LayerLines(t, start, end));

    return items.map(t => Object.isNull(t.block) ? this.lineRow(t.line, t.piece, t.isLowered, found) : this.blockRow(t.block, t.index));
  }

  private lineRow(line: number, index: number, isLowered: boolean, found: readonly LayerLines[]): CodeRow {
    const text: string = this.document.lineText(line);
    const piece: RowPiece = RowPiece.at(this.wraps?.startsOf(line) ?? LineBreaker.unbroken, index, text.length);
    const segments: IReadOnlyList<LineSegment> = this.segmentsOf(text, this.cache, line);
    const fold: CodeFold | null = this.folds.get(line) ?? null;
    const isMarked: boolean = isLowered || piece.isLast && !piece.isBlank;
    const hiding: CodeFold | null = isMarked && !Object.isNull(fold) && fold.collapsed && isLowered === this.lowered.has(fold) ? fold : null;

    return RowBuilder.painted(line + 1, this.numbering?.numberOf(line) ?? null, text, segments, CodeRowKind.Line, line, found,
      fold, piece, line, hiding, Object.isNull(hiding) ? null : this.tailOf(hiding));
  }

  private tailOf(fold: CodeFold): CodeTail | null {
    const line: number | null = FoldTails.lineOf(fold, this.document.lineCount);
    if (Object.isNull(line))
      return null;
    const text: string = this.document.lineText(line);
    const shown: string = text.trimStart();
    const piece: RowPiece = RowPiece.at([text.length - shown.length], 0, text.length);

    return shown.length === 0 ? null
      : new CodeTail(shown, RowBuilder.within(this.segmentsOf(text, this.cache, line), piece), new TextPosition(line, piece.start), new TextPosition(line, text.length));
  }

  private blockRow(block: CodeBlock, index: number): CodeRow {
    const rows: InsertedRows | null = block.rows;
    if (!Object.isNull(rows))
      return rows.rowAt(this, block.line, index);
    const fold: CodeFold = Required.value(block.fold);
    const label: string = fold.label ?? Resources.formatHidden(block.hidden);

    return new CodeRow(null, null, label, TokenSegments.fill(label.length, RowBuilder.NO_TOKENS), CodeRowKind.Fold, [], null, [], null, fold);
  }

  public barRow(bar: CodeBar): CodeRow {
    return new CodeRow(null, null, Resources.empty, RowBuilder.NO_SEGMENTS, CodeRowKind.Bar, [], null, [], bar, null);
  }

  public spacerRow(spacer: CodeSpacer, line: number, index: number): CodeRow {
    const group: CodeGutterActions | null = spacer.marker?.actions ?? spacer.marker?.group ?? null;
    const marker: CodeGutterMarker | null = index === 0 && !Object.isNull(spacer.marker) ? spacer.marker
      : Object.isNull(spacer.sign) && Object.isNull(group) ? null
        : new CodeGutterMarker(line, spacer.sign ?? Resources.empty, spacer.signColor ?? Resources.inherit, null, false, null, group);

    return Object.isNull(spacer.background)
      ? new CodeRow(null, null, Resources.empty, RowBuilder.NO_SEGMENTS, CodeRowKind.Spacer, [], marker, [], null, null)
      : new CodeRow(null, null, Resources.empty, RowBuilder.NO_SEGMENTS, CodeRowKind.Line, [spacer.background], marker, [], null, null);
  }

  public embeddedRow(rows: CodeEmbeddedLines, line: number, piece: RowPiece | null = null): CodeRow {
    const text: string = rows.document.lineText(line);
    const found: readonly LayerLines[] = Object.isNull(rows.decorations) ? [] : [new LayerLines(rows.decorations, line, line + 1)];
    const paired: boolean = !Object.isNull(this.numbering);

    return RowBuilder.painted(paired ? null : line + 1, paired ? line + 1 : null, text, this.segmentsOf(text, rows.tokens, line), CodeRowKind.Embedded,
      line, found, null, piece ?? RowPiece.at(LineBreaker.unbroken, 0, text.length), null);
  }

  private static painted(number: number | null, otherNumber: number | null, text: string, segments: IReadOnlyList<LineSegment>, kind: CodeRowKind, line: number,
    found: readonly LayerLines[], fold: CodeFold | null, piece: RowPiece, documentLine: number | null, hiding: CodeFold | null = null,
    tail: CodeTail | null = null): CodeRow {
    const paints: string[] = [];
    const spans: RowSpan[] = [];
    let marker: CodeGutterMarker | null = null;
    for (const layer of found) {
      for (const decoration of layer.lines.where(t => line >= t.startLine && line < t.startLine + t.lineCount))
        paints.push(decoration.background);
      for (const decoration of layer.ranges.where(t => t.range.start.line <= line && t.range.end.line >= line)) {
        const start: number = Math.max(piece.start, decoration.range.start.line === line ? decoration.range.start.column : 0);
        const end: number = Math.min(piece.end, decoration.range.end.line === line ? decoration.range.end.column : text.length);
        if (end > start)
          spans.push(new RowSpan(start - piece.start, end - piece.start, decoration.background));
      }
      marker = layer.markers.lastOrDefault(t => t.line === line) ?? marker;
    }

    if (piece.isLast && piece.index === 0)
      return new CodeRow(number, otherNumber, text, segments, kind, paints, marker, spans, null, fold, documentLine, hiding, tail);
    const isFirst: boolean = piece.index === 0;

    return new CodeRow(isFirst ? number : null, isFirst ? otherNumber : null, text.slice(piece.start, piece.end), RowBuilder.within(segments, piece), kind, paints,
      isFirst ? marker : RowBuilder.continued(marker), spans, null, isFirst ? fold : null, documentLine, hiding, tail);
  }

  private static continued(marker: CodeGutterMarker | null): CodeGutterMarker | null {
    return Object.isNull(marker) ? null
      : new CodeGutterMarker(marker.line, Resources.empty, marker.color, marker.edge, false, null, marker.actions ?? marker.group);
  }

  private static within(segments: IReadOnlyList<LineSegment>, piece: RowPiece): IReadOnlyList<LineSegment> {
    return segments.where(t => t.start < piece.end && t.end > piece.start)
      .select(t => new LineSegment(Math.max(t.start, piece.start) - piece.start, Math.min(t.end, piece.end) - piece.start, t.type, t.modifiers))
      .toList();
  }

  private segmentsOf(text: string, cache: TokenCache | null, line: number): IReadOnlyList<LineSegment> {
    return TokenSegments.fill(text.length, this.isPlain || Object.isNull(cache) ? RowBuilder.NO_TOKENS : cache.tokensOf(line).tokens);
  }
}
