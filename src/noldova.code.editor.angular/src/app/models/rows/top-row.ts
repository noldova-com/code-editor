/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextPosition } from "@noldova/code.editor";

import type { LayoutRow } from "./layout-row.ts";
import { LineBreaker } from "./line-breaker.ts";
import type { LineWraps } from "./line-wraps.ts";
import type { RowLayout } from "./row-layout.ts";

export class TopRow {
  public readonly line: number;
  private readonly inserted: number | null;
  private readonly place: TextPosition | null;

  private constructor(line: number, inserted: number | null, place: TextPosition | null) {
    this.line = line;
    this.inserted = inserted;
    this.place = place;
  }

  public get isBlank(): boolean {
    return Object.isNull(this.place);
  }

  public rowIn(layout: RowLayout, wraps: LineWraps | null): number | null {
    const place: TextPosition | null = this.place;
    if (Object.isNull(place))
      return null;
    const start: number = layout.rowOfLine(this.line);
    if (Object.isNull(this.inserted))
      return Object.isNull(layout.rowAt(start).block) ? start + TopRow.startsOf(wraps, this.line).findLastIndex(t => t <= place.column) : start;

    return layout.rowOfInserted(this.line, this.inserted, place) ?? start;
  }

  public static ofLine(line: number): TopRow {
    return new TopRow(line, null, new TextPosition(line, 0));
  }

  public static of(layout: RowLayout, wraps: LineWraps | null, row: number): TopRow {
    const item: LayoutRow = layout.rowAt(row);
    if (Object.isNull(item.block)) {
      const start: number | undefined = TopRow.startsOf(wraps, item.line)[item.piece];

      return new TopRow(item.line, null, Object.isUndefined(start) ? null : new TextPosition(item.line, start));
    }
    if (Object.isNull(item.block.rows))
      return TopRow.ofLine(item.line);

    return new TopRow(item.line, layout.insertedIndexOf(item.block), item.block.rows.placeOf(item.index));
  }

  private static startsOf(wraps: LineWraps | null, line: number): readonly number[] {
    return wraps?.startsOf(line) ?? LineBreaker.unbroken;
  }
}
