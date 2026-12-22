/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TextDocument } from "@noldova/code.editor";
import { DiffSide, DocumentDiff } from "@noldova/code.editor.diff";
import { describe, expect, it } from "vitest";

import { PairedRows } from "../../../src/app/models/paired-rows.ts";

describe(PairedRows.name, () => {
  it("gives each line the rows of the line beside it when they're more than its own, before, inside and after a change, and none to a line beside a blank", async () => {
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText("a\nb\nc\nd\ne"), TextDocument.fromText("a\nB\nB2\nc\ne"));
    await diff.settledAsync();
    const rows: PairedRows = new PairedRows(diff, new Map<number, number>([[0, 2], [1, 4], [3, 5], [4, 2]]), new Map<number, number>([[0, 3], [1, 2], [2, 6], [3, 2], [4, 2]]));

    expect([...rows.original]).toEqual([[0, 3], [2, 2]]);
    expect([...rows.modified]).toEqual([[1, 4]]);
    expect([rows.rowsOf(DiffSide.Original, 0, 5), rows.rowsOf(DiffSide.Modified, 1, 3), rows.rowsOf(DiffSide.Modified, 2, 2)]).toEqual([14, 8, 0]);
  });

  it("pairs every line with its own index when nothing changed", async () => {
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText("a\nb"), TextDocument.fromText("a\nb"));
    await diff.settledAsync();
    const rows: PairedRows = new PairedRows(diff, new Map<number, number>([[1, 2]]), new Map<number, number>([[0, 3]]));

    expect([[...rows.original], [...rows.modified]]).toEqual([[[0, 3]], [[1, 2]]]);
  });
});
