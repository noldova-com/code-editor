/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CodePlace } from "@noldova/code.editor.angular";
import { DiffSide, type DocumentDiff, type LineChange } from "@noldova/code.editor.diff";
import { type Enumerable, HashSet, type IReadOnlyList, type IReadOnlySet } from "@noldova/context.collections";

export class DiffPlace {
  /** @internal */
  public static readonly start: DiffPlace = new DiffPlace(null, null, new HashSet<number>(), null);

  /** @internal */
  public readonly original: CodePlace | null;

  /** @internal */
  public readonly modified: CodePlace | null;

  /** @internal */
  public readonly opened: IReadOnlySet<number>;

  /** @internal */
  public readonly changes: IReadOnlyList<LineChange> | null;

  private constructor(original: CodePlace | null, modified: CodePlace | null, opened: IReadOnlySet<number>, changes: IReadOnlyList<LineChange> | null) {
    this.original = original;
    this.modified = modified;
    this.opened = opened;
    this.changes = changes;
  }

  /** @internal */
  public get lead(): DiffSide {
    const isBeside: boolean = Object.isNull(this.modified) || this.modified.isBlank || !Object.isNull(this.modified.embeddedLine);

    return isBeside && !Object.isNull(this.original) ? DiffSide.Original : DiffSide.Modified;
  }

  /** @internal */
  public inlineIn(diff: DocumentDiff): CodePlace | null {
    const original: CodePlace | null = this.lead === DiffSide.Original ? this.original : null;
    const change: LineChange | null = Object.isNull(original) ? null : diff.changeAt(original.line, DiffSide.Original);

    return Object.isNull(original) || Object.isNull(change) ? this.modified : original.atEmbedded(change.modifiedStart, original.line);
  }

  /** @internal */
  public fits(diff: DocumentDiff): boolean {
    return (this.original?.line ?? 0) < diff.original.lineCount && (this.modified?.line ?? 0) < diff.modified.lineCount
      && (Object.isNull(this.changes) || diff.startFrom(this.changes));
  }

  /** @internal */
  public fitsParts(starts: Enumerable<number>): boolean {
    return this.opened.all(t => starts.contains(t));
  }

  /** @internal */
  public static of(original: CodePlace | null, modified: CodePlace | null, opened: IReadOnlySet<number>, changes: IReadOnlyList<LineChange> | null): DiffPlace | null {
    return Object.isNull(original) && Object.isNull(modified) && !opened.any() ? null : new DiffPlace(original, modified, opened, changes);
  }
}
