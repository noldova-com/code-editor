/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextDocument } from "@noldova/code.editor";
import { DocumentDiff, LineChange } from "@noldova/code.editor.diff";
import { HashSet, type IReadOnlySet, List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";

import { DiffPlace } from "../../../src/app/models/diff-place.ts";

describe("DiffPlace", () => {
  it("is none for a view at its start with no part open, and is kept for one with an open part", () => {
    const none: IReadOnlySet<number> = new HashSet<number>();
    const opened: IReadOnlySet<number> = new HashSet<number>([4]);

    expect([DiffPlace.of(null, null, none, null), DiffPlace.of(null, null, opened, null)?.opened]).toEqual([null, opened]);
  });

  it("fits two texts by its lines, and their parts by the first line of each open one", () => {
    const place: DiffPlace | null = DiffPlace.of(null, null, new HashSet<number>([4, 9]), null);
    using diff: DocumentDiff = new DocumentDiff(TextDocument.fromText(""), TextDocument.fromText("a"));

    expect(place?.fits(diff)).toBe(true);
    expect([[4, 9, 12], [4], []].map(t => place?.fitsParts(new List<number>(t)))).toEqual([true, false, false]);
  });

  it("fits two texts whose numbers of lines its changes lead to, and shows them there until the texts are compared", () => {
    const places: readonly (DiffPlace | null)[] = [1, 2].map(t => DiffPlace.of(null, null, new HashSet<number>([4]), new List<LineChange>([new LineChange(0, 0, 1, 0, t)])));
    using diff: DocumentDiff = new DocumentDiff(TextDocument.fromText("a\nb"), TextDocument.fromText("c\nd\nb"));

    expect(places.map(t => [t?.fits(diff), diff.changes.count()])).toEqual([[false, 0], [true, 1]]);
    expect(diff.pending).toBe(true);
  });
});
