/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { AppliedEdit, TextChange, TextRange } from "@noldova/code.editor";
import { DiffSide, LineAnchor, LineChange } from "@noldova/code.editor.diff";
import { ChangeMapper } from "@noldova/code.editor.diff/services/change-mapper.js";
import { type IReadOnlyList, List } from "@noldova/context.collections";

import { RandomLineChanges } from "../fixtures/random-line-changes.fixture.js";
import { Expect } from "../support/expect.js";
import { LineChangeReads } from "../support/line-change-reads.js";

const CHANGES: IReadOnlyList<LineChange> = new List([new LineChange(0, 2, 3, 2, 4), new LineChange(1, 6, 6, 7, 8)]);

@TestClass
export class ChangeMapperTests {
  @TestMethod
  public marksAnEditInAnUnchangedRegionAsAChangeOfTheLinesFacingItOnTheOtherSide(): void {
    Expect.same(["0:2-3>2-4", "1:4-5>5-6", "2:6-6>7-8"], ChangeMapperTests.mapped(DiffSide.Modified, ChangeMapperTests.edit(TextRange.of(5, 0, 5, 1), TextRange.of(5, 0, 5, 1))));
  }

  @TestMethod
  public growsAChangeByTheLinesAnEditInsideItAddsAndMovesTheChangesAfterIt(): void {
    Expect.same(["0:2-3>2-6", "1:6-6>9-10"], ChangeMapperTests.mapped(DiffSide.Modified, ChangeMapperTests.edit(TextRange.of(3, 0, 3, 0), TextRange.of(3, 0, 5, 0))));
  }

  @TestMethod
  public mergesTheChangesAnEditOfTheOriginalSideSpansShrinkingThemByTheLinesItRemoves(): void {
    Expect.same(["0:2-3>2-9"], ChangeMapperTests.mapped(DiffSide.Original, ChangeMapperTests.edit(TextRange.of(2, 0, 6, 0), TextRange.of(2, 0, 2, 0))));
  }

  @TestMethod
  public mapsEveryEditOfAChangeFromTheLastOneBackAndKeepsAnEditBesideAnInsertionApartFromIt(): void {
    Expect.same(["0:0-1>0-1", "1:2-3>2-4", "2:6-6>7-8", "3:7-8>9-11"], ChangeMapperTests.mapped(DiffSide.Modified, ChangeMapperTests.edit(TextRange.of(0, 0, 0, 1), TextRange.of(0, 0, 0, 1)), ChangeMapperTests.edit(TextRange.of(9, 0, 9, 0), TextRange.of(9, 0, 10, 0))));
    Expect.same(["0:2-3>2-4", "1:6-6>7-8", "2:6-7>8-9"], ChangeMapperTests.mapped(DiffSide.Original, ChangeMapperTests.edit(TextRange.of(6, 0, 6, 1), TextRange.of(6, 0, 6, 1))));
  }

  @TestMethod
  public keepsTheAnchorsOfAChangeOnTheirLinesDroppingThoseInsideAnEditThatAddsOrRemovesLines(): void {
    const changes: IReadOnlyList<LineChange> = new List([new LineChange(0, 1, 5, 1, 8, new List([new LineAnchor(2, 3), new LineAnchor(3, 5), new LineAnchor(4, 7)])),
      new LineChange(1, 9, 11, 12, 15, new List([new LineAnchor(10, 13)]))]);
    const anchors = (oldRange: TextRange, newRange: TextRange, side: DiffSide = DiffSide.Modified): readonly string[] =>
      ChangeMapper.through(changes, new TextChange(1, new List([ChangeMapperTests.edit(oldRange, newRange)])), side)
        .select(t => t.anchors.select(a => `${a.original}>${a.modified}`).toArray().join(" ")).toArray();

    Expect.same(["2>3 3>5 4>7", "10>13"], anchors(TextRange.of(5, 0, 5, 1), TextRange.of(5, 0, 5, 2)));
    Expect.same(["2>3 3>6 4>8", "10>14"], anchors(TextRange.of(3, 4, 3, 4), TextRange.of(3, 4, 4, 0)));
    Expect.same(["2>3 4>6", "10>12"], anchors(TextRange.of(4, 0, 5, 0), TextRange.of(4, 0, 4, 0)));
    Expect.same(["2>3 3>5 4>7 10>12"], anchors(TextRange.of(7, 3, 12, 0), TextRange.of(7, 3, 11, 0)));
    Expect.same(["2>3 3>5 5>7", "11>13"], anchors(TextRange.of(3, 4, 3, 4), TextRange.of(3, 4, 4, 0), DiffSide.Original));
  }

  @TestMethod
  public mapsManyEditsAtOnceAsItMapsThemOneByOneFromTheLastOneBack(): void {
    const random: RandomLineChanges = new RandomLineChanges(17);
    for (let round: number = 0; round < 3000; round++) {
      const changes: IReadOnlyList<LineChange> = random.changes();
      const edits: IReadOnlyList<AppliedEdit> = random.edits();
      for (const side of [DiffSide.Original, DiffSide.Modified]) {
        const oneByOne: IReadOnlyList<LineChange> = [...edits].reduceRight((total, t) => ChangeMapper.through(total, new TextChange(1, new List([t])), side), changes);
        const atOnce: IReadOnlyList<LineChange> = ChangeMapper.through(changes, new TextChange(1, edits), side);
        Expect.same(ChangeMapperTests.whole(oneByOne), ChangeMapperTests.whole(atOnce));
      }
    }
  }

  @TestMethod
  public readsTheChangesAboutTwiceAsOftenForTwiceTheEdits(): void {
    const some: number = ChangeMapperTests.readsFor(1000);
    const twice: number = ChangeMapperTests.readsFor(2000);

    Assert.isTrue(twice <= some * 2.5, `The changes' places were read ${some} times, then ${twice}.`);
  }

  private static readsFor(count: number): number {
    const changes: IReadOnlyList<LineChange> = new List(Array.from({ length: count }, (_, i) => new LineChange(i, i * 4, i * 4 + 1, i * 4, i * 4 + 1)));
    const edits: IReadOnlyList<AppliedEdit> = new List(Array.from({ length: count }, (_, i) => ChangeMapperTests.edit(TextRange.of(i * 4 + 2, 0, i * 4 + 2, 1), TextRange.of(i * 4 + 2, 0, i * 4 + 2, 1))));

    return LineChangeReads.during(() => Assert.areEqual(count * 2, ChangeMapper.through(changes, new TextChange(1, edits), DiffSide.Modified).count()));
  }

  private static whole(changes: IReadOnlyList<LineChange>): readonly string[] {
    return changes.select(t => `${t.index}:${t.originalStart}-${t.originalEnd}>${t.modifiedStart}-${t.modifiedEnd} ${t.anchors.select(a => `${a.original}>${a.modified}`).toArray().join(" ")}`).toArray();
  }

  private static edit(oldRange: TextRange, newRange: TextRange): AppliedEdit {
    return new AppliedEdit(oldRange, newRange, "", "", 0);
  }

  private static shapes(changes: IReadOnlyList<LineChange>): readonly string[] {
    return changes.select(t => `${t.index}:${t.originalStart}-${t.originalEnd}>${t.modifiedStart}-${t.modifiedEnd}`).toArray();
  }

  private static mapped(side: DiffSide, ...edits: readonly AppliedEdit[]): readonly string[] {
    return ChangeMapperTests.shapes(ChangeMapper.through(CHANGES, new TextChange(1, new List(edits)), side));
  }
}
