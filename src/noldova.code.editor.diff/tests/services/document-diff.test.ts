/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { TextDocument, TextEdit, TextRange } from "@noldova/code.editor";
import { DiffSide, DocumentDiff, LineChange, MissingSideNotEmptyException } from "@noldova/code.editor.diff";
import type { ChangeRanges } from "@noldova/code.editor.diff";
import { type IReadOnlyList, List } from "@noldova/context.collections";
import { CancellationCallbacksFailedException } from "@noldova/context.threading";

import { ManualRunner } from "../fixtures/manual-runner.fixture.js";
import { WholeAlgorithm } from "../fixtures/whole-algorithm.fixture.js";
import { Expect } from "../support/expect.js";

@TestClass
export class DocumentDiffTests {
  @TestMethod
  public async listsTheChangedLineRangesOfBothSidesInOrderNumbered(): Promise<void> {
    using diff = await DocumentDiffTests.settledDiffAsync("a\nb\nc\nd", "a\nB\nc\nd\ne");

    Expect.same(["0:1-2>1-2:1/1", "1:4-4>4-5:0/1"], DocumentDiffTests.shapes(diff));
  }

  @TestMethod
  public async showsTheChangesItStartsFromUntilTheFirstRunLandsAndNoneThatCantBeItsTexts(): Promise<void> {
    using known = await DocumentDiffTests.settledDiffAsync("a\nb\nc", "a\nB\nc\nd");
    using diff = new DocumentDiff(TextDocument.fromText("a\nb\nc"), TextDocument.fromText("a\nb\nC\nd"));
    let told: number = 0;
    diff.onChange(() => told++);
    const misfits: readonly IReadOnlyList<LineChange>[] = [new List<LineChange>(), new List<LineChange>([new LineChange(0, 1, 1, 0, 1)]),
      new List<LineChange>([new LineChange(0, 0, 2, 0, 3), new LineChange(1, 1, 1, 2, 2)]), new List<LineChange>([new LineChange(0, 0, 9, 0, 10)])];
    const refused: readonly boolean[] = misfits.map(t => diff.startFrom(t));
    const before: readonly unknown[] = [diff.changes.count(), told];
    const taken: boolean = diff.startFrom(known.changes);
    const started: readonly unknown[] = [DocumentDiffTests.shapes(diff).join(), diff.pending, told];
    await diff.settledAsync();
    const landed: string = DocumentDiffTests.shapes(diff).join();
    const late: boolean = diff.startFrom(known.changes);
    using missing = new DocumentDiff(TextDocument.fromText(""), TextDocument.fromText("a\nb"), undefined, undefined, DiffSide.Original);

    Expect.same([false, false, false, false], refused);
    Expect.same([0, 0], before);
    Expect.same([true, DocumentDiffTests.shapes(known).join(), true, 1], [taken, ...started]);
    Expect.same([true, landed, true], [late, DocumentDiffTests.shapes(diff).join(), landed !== DocumentDiffTests.shapes(known).join()]);
    Assert.isTrue(missing.startFrom(missing.changes));
  }

  @TestMethod
  public async findsTheChangedWordsOfAChangeOnEachSideAcrossItsLinesAndKeepsThemUntilTheNextChange(): Promise<void> {
    using diff = await DocumentDiffTests.settledDiffAsync("x\nfoo bar\nif (baz)\np\na\nb\nq", "x\nfoo qux\nif (baz2)\np\nc\nq");
    const first: LineChange = diff.changes.get(0);
    const second: LineChange = diff.changes.get(1);
    const firstRanges: ChangeRanges = diff.rangesOf(first);

    Expect.same(["1:4-1:7", "2:4-2:7"], DocumentDiffTests.ranges(firstRanges.original));
    Expect.same(["1:4-1:7", "2:4-2:8"], DocumentDiffTests.ranges(firstRanges.modified));
    Assert.areEqual(firstRanges, diff.rangesOf(first));
    Expect.same([], DocumentDiffTests.ranges(diff.rangesOf(second).original));
    Expect.same([], DocumentDiffTests.ranges(diff.rangesOf(second).modified));
  }

  @TestMethod
  public async findsNoChangedWordsWhereASideHasNoLinesOrTheChangeIsOverTheLimit(): Promise<void> {
    const long: string = "a".repeat(20001);
    using inserted = await DocumentDiffTests.settledDiffAsync("a", "a\nb");
    using removed = await DocumentDiffTests.settledDiffAsync("a\nb", "a");
    using large = await DocumentDiffTests.settledDiffAsync(long, `${long}b`);

    for (const diff of [inserted, removed, large]) {
      const changeRanges: ChangeRanges = diff.rangesOf(diff.changes.get(0));
      Expect.same([0, 0], [changeRanges.original.count(), changeRanges.modified.count()]);
    }
  }

  @TestMethod
  public async comparesByWordUpToTheLimitItIsGivenAndTellsItsListenersWhenTheLimitChanges(): Promise<void> {
    using diff = await DocumentDiffTests.settledDiffAsync("a c", "a d");
    let told: number = 0;
    diff.onChange(() => told++);
    const change: LineChange = diff.changes.get(0);
    const initial: number = diff.characterDiffLimit;

    diff.characterDiffLimit = 5;
    const limited: number = diff.rangesOf(change).original.count();
    diff.characterDiffLimit = 5;
    diff.characterDiffLimit = 6;

    Expect.same([20000, 0, 1, 6, 2], [initial, limited,
      diff.rangesOf(change).original.count(), diff.characterDiffLimit, told]);
  }

  @TestMethod
  public async leavesOutWhitespaceAtTheStartAndEndOfLinesUntilAskedToShowIt(): Promise<void> {
    const before: string = "if (ready) {\n  one();\n  two();\n  three();\n}";
    const after: string = "if (ready) {\n    one();\n\tTWO();\n    three();  \n}";
    using diff = await DocumentDiffTests.settledDiffAsync(before, after);
    const initial: boolean = diff.showsWhitespaceChanges;
    const hidden: readonly string[] = DocumentDiffTests.shapes(diff);
    let told: number = 0;
    diff.onChange(() => told++);

    diff.showsWhitespaceChanges = false;
    const idle: number = told;
    diff.showsWhitespaceChanges = true;
    const asked: readonly unknown[] = [told, diff.pending, ...DocumentDiffTests.shapes(diff)];
    await diff.settledAsync();

    Expect.same([false, "0:2-3>2-3:1/1"], [initial, ...hidden]);
    Expect.same([0, 1, true, "0:2-3>2-3:1/1"], [idle, ...asked]);
    Expect.same(["0:1-4>1-4:3/3"], DocumentDiffTests.shapes(diff));
  }

  @TestMethod
  public async saysWhenTheOnlyChangesItLeavesOutAreWhitespace(): Promise<void> {
    const modified: TextDocument = TextDocument.fromText("  a\n   \nb");
    using diff = new DocumentDiff(TextDocument.fromText("a\n\nb "), modified);
    const pending: boolean = diff.hidesOnlyWhitespaceChanges;
    await diff.settledAsync();
    const hidden: readonly unknown[] = [diff.hidesOnlyWhitespaceChanges, diff.changes.count()];
    using same = await DocumentDiffTests.settledDiffAsync("a", "a");
    using changed = await DocumentDiffTests.settledDiffAsync("a\nb", " a\nc");

    modified.apply(new List([new TextEdit(TextRange.of(2, 0, 2, 1), "c")]));
    const edited: boolean = diff.hidesOnlyWhitespaceChanges;
    diff.showsWhitespaceChanges = true;
    modified.apply(new List([new TextEdit(TextRange.of(2, 0, 2, 1), "b")]));
    await diff.settledAsync();

    Expect.same([false, true, 0], [pending, ...hidden]);
    Expect.same([false, false, true], [same.hidesOnlyWhitespaceChanges, changed.hidesOnlyWhitespaceChanges, edited]);
    Expect.same([false, "0:0-3>0-3:3/3"], [diff.hidesOnlyWhitespaceChanges, ...DocumentDiffTests.shapes(diff)]);
  }

  @TestMethod
  public async keepsSayingThatOnlyWhitespaceChangedUntilTheRunAfterAnEditLands(): Promise<void> {
    const runner: ManualRunner = new ManualRunner();
    const modified: TextDocument = TextDocument.fromText(" a");
    using diff = new DocumentDiff(TextDocument.fromText("a"), modified, undefined, runner);
    const said: boolean[] = [diff.hidesOnlyWhitespaceChanges];
    await runner.answerAsync(0);
    said.push(diff.hidesOnlyWhitespaceChanges);

    modified.apply(new List([new TextEdit(TextRange.of(0, 0, 0, 0), " ")]));
    said.push(diff.hidesOnlyWhitespaceChanges);
    await runner.answerAsync(1);
    said.push(diff.hidesOnlyWhitespaceChanges);
    modified.apply(new List([new TextEdit(TextRange.of(0, 2, 0, 3), "b")]));
    said.push(diff.hidesOnlyWhitespaceChanges);
    await runner.answerAsync(2);

    Expect.same([[false, true, true, true, true], false], [said, diff.hidesOnlyWhitespaceChanges]);
  }

  @TestMethod
  public diffsNoMoreForTheWhitespaceSettingOnceDisposed(): void {
    const runner: ManualRunner = new ManualRunner();
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText(" a"), undefined, runner);

    diff[Symbol.dispose]();
    diff.showsWhitespaceChanges = true;

    Expect.same([1, false], [runner.count, diff.showsWhitespaceChanges]);
  }

  @TestMethod
  public async diffsWithTheAlgorithmItIsGivenForLinesAndForWords(): Promise<void> {
    const algorithm: WholeAlgorithm = new WholeAlgorithm();
    using diff = new DocumentDiff(TextDocument.fromText("a\nb"), TextDocument.fromText("a\nc\nd"), algorithm);
    await diff.settledAsync();

    Expect.same(["0:0-2>0-3:2/3"], DocumentDiffTests.shapes(diff));
    Expect.same([], DocumentDiffTests.ranges(diff.rangesOf(diff.changes.get(0)).original));
    Assert.areEqual(algorithm, diff.algorithm);
    Assert.areEqual(2, algorithm.calls);
  }

  @TestMethod
  public async comparesAgainAfterAnEditToEitherSideTellsItsListenersAndDropsTheOldCharacters(): Promise<void> {
    const original: TextDocument = TextDocument.fromText("a\nb");
    const modified: TextDocument = TextDocument.fromText("a\nb");
    using diff = new DocumentDiff(original, modified);
    await diff.settledAsync();
    let told: number = 0;
    const stop: () => void = diff.onChange(() => told++);

    modified.apply(new List([new TextEdit(TextRange.of(1, 0, 1, 1), "c")]));
    await diff.settledAsync();
    const before: ChangeRanges = diff.rangesOf(diff.changes.get(0));
    original.apply(new List([new TextEdit(TextRange.of(0, 0, 0, 1), "z")]));
    await diff.settledAsync();
    stop();
    modified.apply(new List([new TextEdit(TextRange.of(0, 0, 0, 1), "z")]));
    await diff.settledAsync();

    Assert.areEqual(4, told);
    Expect.same(["0:1-2>1-2:1/1"], DocumentDiffTests.shapes(diff));
    Assert.areNotEqual(before, diff.rangesOf(diff.changes.get(0)));
  }

  @TestMethod
  public async stopsFollowingBothSidesOnceDisposedAndCancelsTheRunningDiff(): Promise<void> {
    const runner: ManualRunner = new ManualRunner();
    const original: TextDocument = TextDocument.fromText("a");
    const modified: TextDocument = TextDocument.fromText("a");
    const diff: DocumentDiff = new DocumentDiff(original, modified, undefined, runner);

    diff[Symbol.dispose]();
    modified.apply(new List([new TextEdit(TextRange.of(0, 0, 0, 1), "b")]));
    original.apply(new List([new TextEdit(TextRange.of(0, 0, 0, 1), "c")]));
    await diff.settledAsync();

    Expect.same([[], 1, true], [DocumentDiffTests.shapes(diff), runner.count, runner.canceled(0)]);
  }

  @TestMethod
  public async cancelsOnlyTheRunStillOutWhenDisposedLeavingTheTokensOfRunsThatLanded(): Promise<void> {
    const runner: ManualRunner = new ManualRunner();
    const modified: TextDocument = TextDocument.fromText("a");
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText("a"), modified, undefined, runner);

    await runner.answerAsync(0);
    modified.apply(new List([new TextEdit(TextRange.of(0, 0, 0, 1), "b")]));
    diff[Symbol.dispose]();

    Expect.same([2, false, true], [runner.count, runner.canceled(0), runner.canceled(1)]);
  }

  @TestMethod
  public async stopsFollowingBothSidesAndTellsItsListenersWhenCancelingTheRunningDiffThrows(): Promise<void> {
    const runner: ManualRunner = new ManualRunner(true);
    const modified: TextDocument = TextDocument.fromText("a");
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText("a"), modified, undefined, runner);
    await runner.answerAsync(0);
    let told: number = 0;
    diff.onChange(() => told++);
    modified.apply(new List([new TextEdit(TextRange.of(0, 0, 0, 1), "b")]));

    Assert.throws(() => diff[Symbol.dispose](), CancellationCallbacksFailedException);
    const toldOnDispose: number = told;
    modified.apply(new List([new TextEdit(TextRange.of(0, 0, 0, 1), "c")]));

    Expect.same([2, 2, 2, true], [runner.count, toldOnDispose, told, runner.canceled(1)]);
  }

  @TestMethod
  public async findsTheChangeALineOfEitherSideIsInAndNoneForALineOutsideEveryChange(): Promise<void> {
    using diff = await DocumentDiffTests.settledDiffAsync("a\nb\nc\nd\ne", "a\nB\nB2\nc\ne");

    Assert.areEqual(0, diff.changeAt(2, DiffSide.Modified)?.index);
    Assert.areEqual(0, diff.changeAt(1, DiffSide.Original)?.index);
    Assert.areEqual(1, diff.changeAt(3, DiffSide.Original)?.index);
    Assert.areEqual(null, diff.changeAt(4, DiffSide.Modified));
    Assert.areEqual(null, diff.changeAt(3, DiffSide.Modified));
    Assert.areEqual(null, diff.changeAt(0, DiffSide.Modified));
  }

  @TestMethod
  public async stepsToTheNextAndThePreviousChangeFromALineWrappingAtTheEnds(): Promise<void> {
    using diff = await DocumentDiffTests.settledDiffAsync("a\nb\nc\nd\ne", "a\nB\nc\nd\nE");

    Assert.areEqual(0, diff.changeAfter(0, DiffSide.Modified)?.index);
    Assert.areEqual(1, diff.changeAfter(1, DiffSide.Original)?.index);
    Assert.areEqual(0, diff.changeAfter(4, DiffSide.Modified)?.index);
    Assert.areEqual(0, diff.changeBefore(4, DiffSide.Modified)?.index);
    Assert.areEqual(1, diff.changeBefore(1, DiffSide.Original)?.index);
  }

  @TestMethod
  public async listsTheUnchangedRegionsItCanHideKeepingContextLinesAroundEachChangeWhenEnoughLinesAreLeftToHide(): Promise<void> {
    const before: readonly string[] = Array.from({ length: 40 }, (_, i) => `line ${i}`);
    const after: readonly string[] = [...before.slice(0, 10), "new a", "new b", ...before.slice(10, 30), "X30", ...before.slice(31)];
    using diff = await DocumentDiffTests.settledDiffAsync(before.join("\n"), after.join("\n"));
    using same = await DocumentDiffTests.settledDiffAsync("a\nb\nc\nd\ne\nf\ng\nh", "a\nb\nc\nd\ne\nf\ng\nh");

    Expect.same(["0>0:7", "13>15:14", "34>36:6"], DocumentDiffTests.regionShapes(diff, 3));
    Expect.same(["0>0:7", "13>15:14"], DocumentDiffTests.regionShapes(diff, 7));
    Expect.same([], same.unchangedRegions(3, 3).toArray());
  }

  @TestMethod
  public async findsNoChangeAtAfterOrBeforeAnyLineOfEqualTexts(): Promise<void> {
    using diff = await DocumentDiffTests.settledDiffAsync("a\nb", "a\nb");

    Assert.areEqual(null, diff.changeAt(0, DiffSide.Modified));
    Assert.areEqual(null, diff.changeAfter(0, DiffSide.Modified));
    Assert.areEqual(null, diff.changeBefore(1, DiffSide.Modified));
  }

  @TestMethod
  public async diffsThroughItsRunnerShowingNoChangesUntilTheResultLandsThenTellingItsListeners(): Promise<void> {
    const runner: ManualRunner = new ManualRunner();
    using diff = new DocumentDiff(TextDocument.fromText("a\nb"), TextDocument.fromText("c\nb"), undefined, runner);
    let told: number = 0;
    diff.onChange(() => told++);

    Expect.same([true, [], 1], [diff.pending, DocumentDiffTests.shapes(diff), runner.count]);
    await runner.answerAsync(0);

    Expect.same([false, false, ["0:0-1>0-1:1/1"], 1], [diff.pending, diff.failed, DocumentDiffTests.shapes(diff), told]);
  }

  @TestMethod
  public async dropsAResultForTextEditedWhileItRanShowsTheOldChangesMovedThroughTheEditMeanwhileAndDiffsAgain(): Promise<void> {
    const runner: ManualRunner = new ManualRunner();
    const modified: TextDocument = TextDocument.fromText("b\nx\ny\nz");
    using diff = new DocumentDiff(TextDocument.fromText("a\nx\ny\nz"), modified, undefined, runner);
    let told: number = 0;
    diff.onChange(() => told++);

    modified.apply(new List([new TextEdit(TextRange.of(2, 0, 2, 1), "c")]));
    Expect.same([true, ["0:2-3>2-3:1/1"], 1], [diff.pending, DocumentDiffTests.shapes(diff), runner.count]);
    await runner.answerAsync(0);
    Expect.same([true, ["0:2-3>2-3:1/1"], 2], [diff.pending, DocumentDiffTests.shapes(diff), runner.count]);
    await runner.answerAsync(1);

    Expect.same([false, ["0:0-1>0-1:1/1", "1:2-3>2-3:1/1"], 2], [diff.pending, DocumentDiffTests.shapes(diff), told]);
  }

  @TestMethod
  public async keepsTheMappedChangesAndSaysItFailedWhenItsRunnerFailsThenDiffsAgainAfterTheNextEdit(): Promise<void> {
    const runner: ManualRunner = new ManualRunner();
    const modified: TextDocument = TextDocument.fromText("c\nb");
    using diff = new DocumentDiff(TextDocument.fromText("a\nb"), modified, undefined, runner);
    let told: number = 0;
    diff.onChange(() => told++);

    await runner.failAsync(0);
    Expect.same([false, true, [], 1], [diff.pending, diff.failed, DocumentDiffTests.shapes(diff), told]);
    modified.apply(new List([new TextEdit(TextRange.of(1, 0, 1, 1), "d")]));
    Expect.same([true, ["0:1-2>1-2:1/1"], 2], [diff.pending, DocumentDiffTests.shapes(diff), runner.count]);
    await runner.answerAsync(1);

    Expect.same([false, false, ["0:0-2>0-2:2/2"]], [diff.pending, diff.failed, DocumentDiffTests.shapes(diff)]);
  }

  @TestMethod
  public async waitsUntilNoDiffIsRunningWhenAskedToSettle(): Promise<void> {
    const runner: ManualRunner = new ManualRunner();
    const modified: TextDocument = TextDocument.fromText("b");
    using diff = new DocumentDiff(TextDocument.fromText("a"), modified, undefined, runner);
    let settled: boolean = false;
    const settling: Promise<void> = diff.settledAsync().then(() => {
      settled = true;
    });

    modified.apply(new List([new TextEdit(TextRange.of(0, 0, 0, 1), "c")]));
    await runner.answerAsync(0);
    Assert.isFalse(settled);
    await runner.answerAsync(1);
    await settling;

    Expect.same([true, false], [settled, diff.pending]);
  }

  @TestMethod
  public async ignoresAResultOrAFailureThatLandsAfterItIsDisposed(): Promise<void> {
    const runner: ManualRunner = new ManualRunner();
    const answered: DocumentDiff = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText("b"), undefined, runner);
    const failed: DocumentDiff = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText("b"), undefined, runner);
    let told: number = 0;
    answered.onChange(() => told++);
    failed.onChange(() => told++);

    answered[Symbol.dispose]();
    failed[Symbol.dispose]();
    await runner.answerAsync(0);
    await runner.failAsync(1);

    Expect.same([[], [], false, 2], [DocumentDiffTests.shapes(answered), DocumentDiffTests.shapes(failed), failed.failed, told]);
  }

  @TestMethod
  public async givesADiffWithAMissingSideOneChangeOfEveryLineOfTheOtherSideButALastEmptyOneAndNoneOfTheMissingSideBlankLinesIncluded(): Promise<void> {
    Expect.same([
      ["Original", "false", "0:0-0>0-3:0/3"],
      ["Original", "false", "0:0-0>0-3:0/3"],
      ["Modified", "false", "0:0-4>0-0:4/0"],
      ["Modified", "false", "0:0-4>0-0:4/0"],
      ["Original", "false"]
    ], [
      await DocumentDiffTests.oneSidedShapesAsync("", "a\n\nb\n", DiffSide.Original),
      await DocumentDiffTests.oneSidedShapesAsync("", "a\n\nb", DiffSide.Original),
      await DocumentDiffTests.oneSidedShapesAsync("a\n\n\nb\n", "", DiffSide.Modified),
      await DocumentDiffTests.oneSidedShapesAsync("a\n\n\nb", "", DiffSide.Modified),
      await DocumentDiffTests.oneSidedShapesAsync("", "", DiffSide.Original)
    ]);
  }

  @TestMethod
  public async followsAnEditToTheSideOfADiffWithAMissingSideWithOneWholeChangeAtOnceTellingItsListeners(): Promise<void> {
    const modified: TextDocument = TextDocument.fromText("a\nb\n");
    using diff = new DocumentDiff(TextDocument.fromText(""), modified, undefined, undefined, DiffSide.Original);
    let told: number = 0;
    const stop: () => void = diff.onChange(() => told++);

    modified.apply(new List([new TextEdit(TextRange.of(2, 0, 2, 0), "c")]));
    stop();
    using plain = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText("b"));

    Expect.same(["0:0-0>0-3:0/3", "false", "true", "null"], [...DocumentDiffTests.shapes(diff), String(diff.pending), String(told > 0), String(plain.missingSide)]);
  }

  @TestMethod
  public throwsWhenTheSideItIsToldIsMissingHasTextNamingThatSide(): void {
    const original: MissingSideNotEmptyException = DocumentDiffTests.missingSideErrorOf("a", "", DiffSide.Original);
    const modified: MissingSideNotEmptyException = DocumentDiffTests.missingSideErrorOf("", "\n", DiffSide.Modified);

    Expect.same([DiffSide.Original, "The missing Original side of a diff must be the empty text.", "MissingSideNotEmptyException", DiffSide.Modified],
      [original.side, original.message, original.name, modified.side]);
  }

  private static async oneSidedShapesAsync(original: string, modified: string, missing: DiffSide): Promise<readonly string[]> {
    using diff = new DocumentDiff(TextDocument.fromText(original), TextDocument.fromText(modified), undefined, undefined, missing);
    await diff.settledAsync();

    return [String(diff.missingSide), String(diff.pending), ...DocumentDiffTests.shapes(diff)];
  }

  private static missingSideErrorOf(original: string, modified: string, missing: DiffSide): MissingSideNotEmptyException {
    return Assert.throws(() => new DocumentDiff(TextDocument.fromText(original), TextDocument.fromText(modified), undefined, undefined, missing), MissingSideNotEmptyException);
  }

  private static regionShapes(diff: DocumentDiff, minimum: number): readonly string[] {
    return diff.unchangedRegions(3, minimum).select(t => `${t.originalStart}>${t.modifiedStart}:${t.length}`).toArray();
  }

  private static shapes(diff: DocumentDiff): readonly string[] {
    return diff.changes.select(t => `${t.index}:${t.originalStart}-${t.originalEnd}>${t.modifiedStart}-${t.modifiedEnd}:${t.originalLength}/${t.modifiedLength}`).toArray();
  }

  private static ranges(values: IReadOnlyList<TextRange>): readonly string[] {
    return values.select(t => `${t.start.line}:${t.start.column}-${t.end.line}:${t.end.column}`).toArray();
  }

  private static async settledDiffAsync(original: string, modified: string): Promise<DocumentDiff> {
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText(original), TextDocument.fromText(modified));
    await diff.settledAsync();

    return diff;
  }
}
