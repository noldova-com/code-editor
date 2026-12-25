/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CodePlace } from "@noldova/code.editor.angular";
import { DiffSide, type DocumentDiff } from "@noldova/code.editor.diff";
import type { Enumerable, IReadOnlySet } from "@noldova/context.collections";

export class DiffPlace {
  /** @internal */
  public readonly original: CodePlace | null;

  /** @internal */
  public readonly modified: CodePlace | null;

  /** @internal */
  public readonly opened: IReadOnlySet<number>;

  private constructor(original: CodePlace | null, modified: CodePlace | null, opened: IReadOnlySet<number>) {
    this.original = original;
    this.modified = modified;
    this.opened = opened;
  }

  /** @internal */
  public get lead(): DiffSide {
    return !Object.isNull(this.original) && this.modified?.isBlank !== false ? DiffSide.Original : DiffSide.Modified;
  }

  /** @internal */
  public fits(diff: DocumentDiff): boolean {
    return (this.original?.line ?? 0) < diff.original.lineCount && (this.modified?.line ?? 0) < diff.modified.lineCount;
  }

  /** @internal */
  public fitsParts(starts: Enumerable<number>): boolean {
    return this.opened.all(t => starts.contains(t));
  }

  /** @internal */
  public static of(original: CodePlace | null, modified: CodePlace | null, opened: IReadOnlySet<number>): DiffPlace | null {
    return Object.isNull(original) && Object.isNull(modified) && !opened.any() ? null : new DiffPlace(original, modified, opened);
  }
}
