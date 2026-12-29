/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Required, TextPosition } from "@noldova/code.editor";

import type { LayoutRow } from "./layout-row.ts";
import { LineBreaker } from "./line-breaker.ts";
import type { LineWraps } from "./line-wraps.ts";
import type { RowLayout } from "./row-layout.ts";

export class TopRow {
  public readonly line: number;
  private readonly embedded: TextPosition | null;
  private readonly inserted: number | null;
  private readonly place: TextPosition | null;
  private readonly isLowered: boolean;

  private constructor(line: number, inserted: number | null, place: TextPosition | null, embedded: TextPosition | null = null, isLowered: boolean = false) {
    this.line = line;
    this.inserted = inserted;
    this.place = place;
    this.embedded = embedded;
    this.isLowered = isLowered;
  }

  public get embeddedLine(): number | null {
    return this.embedded?.line ?? null;
  }

  public get column(): number {
    return this.place?.column ?? 0;
  }

  public get isBlank(): boolean {
    return Object.isNull(this.place);
  }

  public rowIn(layout: RowLayout, wraps: LineWraps | null): number | null {
    const place: TextPosition | null = this.place;
    if (Object.isNull(place))
      return null;
    const start: number = layout.rowOfLine(this.line);
    if (Object.isNull(this.inserted) && !Object.isNull(this.embedded))
      return layout.rowOfEmbedded(this.line, this.embedded) ?? start;
    if (this.isLowered && layout.shows(this.line, start))
      return layout.rowOfLowered(this.line) ?? start + TopRow.startsOf(wraps, this.line).length - 1;
    if (Object.isNull(this.inserted))
      return layout.shows(this.line, start) ? start + TopRow.startsOf(wraps, this.line).findLastIndex(t => t <= place.column) : start;

    return layout.rowOfInserted(this.line, this.inserted, place) ?? start;
  }

  public static ofLine(line: number, column: number = 0): TopRow {
    return new TopRow(line, null, new TextPosition(line, column));
  }

  public static ofEmbedded(line: number, embeddedLine: number, column: number): TopRow {
    return new TopRow(line, null, new TextPosition(line, column), new TextPosition(embeddedLine, column));
  }

  public static of(layout: RowLayout, wraps: LineWraps | null, row: number): TopRow {
    const item: LayoutRow = layout.rowAt(row);
    if (item.isLowered)
      return new TopRow(item.line, null, new TextPosition(item.line, Required.at(TopRow.startsOf(wraps, item.line), item.piece - 1)), null, true);
    if (Object.isNull(item.block)) {
      const start: number | undefined = TopRow.startsOf(wraps, item.line)[item.piece];

      return new TopRow(item.line, null, Object.isUndefined(start) ? null : new TextPosition(item.line, start));
    }
    if (Object.isNull(item.block.rows))
      return TopRow.ofLine(item.line);

    const place: TextPosition | null = item.block.rows.placeOf(item.index);
    const firstLine: number | null = item.block.rows.firstLine;

    return new TopRow(item.line, layout.insertedIndexOf(item.block), place,
      Object.isNull(place) || Object.isNull(firstLine) ? null : new TextPosition(firstLine + place.line, place.column));
  }

  private static startsOf(wraps: LineWraps | null, line: number): readonly number[] {
    return wraps?.startsOf(line) ?? LineBreaker.unbroken;
  }
}
