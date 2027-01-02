/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { EditKind, EditorSession, EditTransaction, TextEdit, TextPosition, TextRange, TextSelection } from "@noldova/code.editor";
import { ConflictChoice, ConflictMarkersException, ConflictState, MergeDocument } from "@noldova/code.editor.merge";
import { List } from "@noldova/context.collections";

import { Expect } from "../support/expect.js";

@TestClass
export class MergeDocumentTests {
  @TestMethod
  public mergesTheChangesOfOneSideOrTheSameChangeOnBothWithNoConflict(): void {
    const merge = MergeDocument.fromSides("a\nb\nc\nd\n", "a\nB\nc\nd\n", "a\nB\nc\nD\nE");

    Assert.areEqual("a\nB\nc\nD\nE", merge.document.text());
    Assert.areEqual(0, merge.conflicts.count());
    Assert.areEqual(0, merge.unresolvedCount());
  }

  @TestMethod
  public startsEachConflictUnresolvedWithTheBasesTextAndFindsItByOffset(): void {
    const merge = MergeDocumentTests.conflicted();

    Assert.areEqual("a\nb\nc\n", merge.document.text());
    Expect.same([["b\n", "X\n", "Y\n", 2, 4]], merge.conflicts.select(t => [t.base, t.ours, t.theirs, t.start, t.end]).toArray());
    Assert.areEqual(ConflictState.Unresolved, merge.stateOf(0));
    Assert.areEqual(1, merge.unresolvedCount());
    Assert.areEqual(0, merge.conflictAt(3));
    Assert.areEqual(0, merge.conflictAt(4));
    Assert.areEqual(null, merge.conflictAt(1));
  }

  @TestMethod
  public acceptsASideOrBothInEitherOrderAsOneUndoableStepThatRestoresTheConflict(): void {
    const merge = MergeDocumentTests.conflicted();

    merge.accept(0, ConflictChoice.Ours, 0);
    Assert.areEqual("a\nX\nc\n", merge.document.text());
    Assert.areEqual(ConflictState.Ours, merge.stateOf(0));
    Assert.areEqual(0, merge.unresolvedCount());
    merge.accept(0, ConflictChoice.BothTheirsFirst, 10);
    Assert.areEqual("Y\nX\n", merge.conflictText(0));
    Assert.areEqual(ConflictState.BothTheirsFirst, merge.stateOf(0));
    merge.accept(0, ConflictChoice.BothOursFirst, 20);
    Assert.areEqual(ConflictState.BothOursFirst, merge.stateOf(0));
    merge.accept(0, ConflictChoice.Theirs, 30);
    Assert.areEqual(ConflictState.Theirs, merge.stateOf(0));

    merge.history.undo();
    Assert.areEqual(ConflictState.BothOursFirst, merge.stateOf(0));
    merge.history.undo();
    merge.history.undo();
    merge.history.undo();
    Assert.areEqual("a\nb\nc\n", merge.document.text());
    Assert.areEqual(ConflictState.Unresolved, merge.stateOf(0));
    merge.history.redo();
    Assert.areEqual(ConflictState.Ours, merge.stateOf(0));
  }

  @TestMethod
  public acceptsASideForEveryUnresolvedConflictAsOneUndoableStepLeavingResolvedOnesAsTheyAre(): void {
    const merge = MergeDocument.fromSides("a\nb\nc\nd\ne\n", "a\nX1\nc\nX2\ne\n", "a\nY1\nc\nY2\ne\n");
    merge.accept(1, ConflictChoice.Ours, 0);

    merge.acceptAll(ConflictChoice.Theirs, 10);
    Assert.areEqual("a\nY1\nc\nX2\ne\n", merge.document.text());
    Expect.same([ConflictState.Theirs, ConflictState.Ours], [merge.stateOf(0), merge.stateOf(1)]);
    Assert.areEqual(null, merge.acceptAll(ConflictChoice.Ours, 20));

    merge.history.undo();
    Assert.areEqual("a\nb\nc\nX2\ne\n", merge.document.text());
    Expect.same([ConflictState.Unresolved, ConflictState.Ours], [merge.stateOf(0), merge.stateOf(1)]);
  }

  @TestMethod
  public marksASuggestedTextUntilThePersonEditsItAndResetsToTheBase(): void {
    const merge = MergeDocumentTests.conflicted();

    merge.setConflictText(0, "S\n", 0);
    Assert.areEqual(ConflictState.Suggested, merge.stateOf(0));
    MergeDocumentTests.edit(merge, 10, MergeDocumentTests.replace(merge, 3, 3, "!"));
    Assert.areEqual("S!\n", merge.conflictText(0));
    Assert.areEqual(ConflictState.Edited, merge.stateOf(0));
    merge.reset(0, 20);
    Assert.areEqual("b\n", merge.conflictText(0));
    Assert.areEqual(ConflictState.Unresolved, merge.stateOf(0));
  }

  @TestMethod
  public keepsTextTypedRightBeforeOrAfterAConflictOutOfItAndMovesItWithEditsBeforeIt(): void {
    const merge = MergeDocumentTests.conflicted();

    MergeDocumentTests.edit(merge, 0, MergeDocumentTests.replace(merge, 0, 0, "11"), MergeDocumentTests.replace(merge, 2, 2, "<"), MergeDocumentTests.replace(merge, 4, 4, ">"));

    Assert.areEqual("11a\n<b\n>c\n", merge.document.text());
    Expect.same([5, 7], [merge.conflicts.tryGet(0)?.start, merge.conflicts.tryGet(0)?.end]);
    Assert.areEqual(ConflictState.Unresolved, merge.stateOf(0));
  }

  @TestMethod
  public growsAConflictOverADeletionThatCrossesItsStartOrItsEndAndShrinksItForOneInside(): void {
    const merge = MergeDocument.fromSides("a\nb\nc\nd\n", "a\nX\nY\nd\n", "a\nP\nQ\nd\n");
    Expect.same([2, 6], [merge.conflicts.tryGet(0)?.start, merge.conflicts.tryGet(0)?.end]);

    MergeDocumentTests.edit(merge, 0, MergeDocumentTests.replace(merge, 1, 3, ""));
    Expect.same([1, 4], [merge.conflicts.tryGet(0)?.start, merge.conflicts.tryGet(0)?.end]);
    MergeDocumentTests.edit(merge, 10, MergeDocumentTests.replace(merge, 3, 5, "ZZZ"));
    Expect.same([1, 6], [merge.conflicts.tryGet(0)?.start, merge.conflicts.tryGet(0)?.end]);
    MergeDocumentTests.edit(merge, 20, MergeDocumentTests.replace(merge, 2, 4, ""));
    Expect.same([1, 4], [merge.conflicts.tryGet(0)?.start, merge.conflicts.tryGet(0)?.end]);
    Assert.areEqual(ConflictState.Edited, merge.stateOf(0));
  }

  @TestMethod
  public takesTextTypedIntoAnEmptyConflictIntoIt(): void {
    const merge = MergeDocument.fromSides("a\n", "a\nX\n", "a\nY\n");
    Expect.same([2, 2], [merge.conflicts.tryGet(0)?.start, merge.conflicts.tryGet(0)?.end]);

    MergeDocumentTests.edit(merge, 0, MergeDocumentTests.replace(merge, 2, 2, "T\n"));

    Assert.areEqual("T\n", merge.conflictText(0));
    Assert.areEqual(ConflictState.Edited, merge.stateOf(0));
    merge.history.undo();
    merge.accept(0, ConflictChoice.Theirs, 10);
    Assert.areEqual("a\nY\n", merge.document.text());
  }

  @TestMethod
  public putsEachConflictBackWhereItWasWhenADeletionOfTheWholeResultIsUndoneSoTakingASideReplacesItAlone(): void {
    const merge = MergeDocumentTests.twoConflicts();

    MergeDocumentTests.edit(merge, 0, MergeDocumentTests.replace(merge, 0, merge.document.length, ""));
    Expect.same([[0, 0], [0, 0]], MergeDocumentTests.ranges(merge));
    merge.history.undo();
    Expect.same([[2, 4], [6, 8]], MergeDocumentTests.ranges(merge));
    Assert.areEqual(2, merge.unresolvedCount());

    merge.history.redo();
    Expect.same([[0, 0], [0, 0]], MergeDocumentTests.ranges(merge));
    merge.history.undo();
    Assert.areEqual(2, merge.unresolvedCount());
    merge.accept(1, ConflictChoice.Ours, 10);
    Assert.areEqual("a\nb\nc\nX2\ne\n", merge.document.text());
  }

  @TestMethod
  public putsTheConflictsAPasteOrTypingWentAcrossBackAsItIsUndoneAndMovesTheOthers(): void {
    const merge = MergeDocumentTests.twoConflicts();

    MergeDocumentTests.edit(merge, 0, MergeDocumentTests.replace(merge, 1, 5, "long\npasted\ntext"));
    Expect.same([[1, 17], [18, 20]], MergeDocumentTests.ranges(merge));
    merge.history.undo();
    Expect.same([[2, 4], [6, 8]], MergeDocumentTests.ranges(merge));

    const session = new EditorSession(merge.document, merge.history);
    session.select(new List([new TextSelection(new TextPosition(0, 1), new TextPosition(2, 0))]));
    session.type("x", 20);
    session.type("y", 21);
    merge.history.undo();

    Assert.areEqual("a\nb\nc\nd\ne\n", merge.document.text());
    Expect.same([[2, 4], [6, 8]], MergeDocumentTests.ranges(merge));
    Assert.areEqual(2, merge.unresolvedCount());
  }

  @TestMethod
  public givesATextPutOverSeveralConflictsToTheFirstSoTheSideTakenForEachKeepsItsLines(): void {
    for (const [start, end, text, ranges, result] of [
      [3, 7, "P\n", [[2, 5], [5, 6]], "a\nX1\nY2\ne\n"],
      [2, 8, "P\n", [[2, 4], [4, 4]], "a\nX1\nY2\ne\n"],
      [0, 10, "P", [[0, 1], [1, 1]], "X1\nY2\n"],
      [3, 7, "", [[2, 3], [3, 4]], "a\nX1\nY2\ne\n"],
      [0, 10, "", [[0, 0], [0, 0]], "X1\nY2\n"]
    ] as const) {
      for (const order of [[0, 1], [1, 0]]) {
        const merge = MergeDocumentTests.twoConflicts();
        const states = [MergeDocumentTests.look(merge)];
        MergeDocumentTests.edit(merge, 0, MergeDocumentTests.replace(merge, start, end, text));
        Expect.same(ranges, MergeDocumentTests.ranges(merge));
        states.push(MergeDocumentTests.look(merge));
        for (const [time, index] of order.entries()) {
          merge.accept(index, index === 0 ? ConflictChoice.Ours : ConflictChoice.Theirs, 10 + time * 10);
          states.push(MergeDocumentTests.look(merge));
        }

        Assert.areEqual(result, merge.document.text());
        Expect.same(["X1\n", "Y2\n"], [merge.conflictText(0), merge.conflictText(1)]);
        for (const state of states.slice(0, -1).reverse()) {
          merge.history.undo();
          Expect.same(state, MergeDocumentTests.look(merge));
        }
        for (const state of states.slice(1)) {
          merge.history.redo();
          Expect.same(state, MergeDocumentTests.look(merge));
        }
      }
    }
  }

  @TestMethod
  public givesEachOfSeveralTextsOfOneChangeToTheFirstConflictItGoesOver(): void {
    const three = (): MergeDocument => MergeDocument.fromSides("a\nb\nc\nd\ne\nf\ng\n", "a\nX1\nc\nX2\ne\nX3\ng\n", "a\nY1\nc\nY2\ne\nY3\ng\n");
    const one = three();
    MergeDocumentTests.edit(one, 0, MergeDocumentTests.replace(one, 2, 12, "P\n"));
    Expect.same([[2, 4], [4, 4], [4, 4]], MergeDocumentTests.ranges(one));
    const two = three();
    MergeDocumentTests.edit(two, 0, MergeDocumentTests.replace(two, 3, 7, "P"), MergeDocumentTests.replace(two, 7, 11, "Q"));
    Expect.same([[2, 4], [4, 5], [5, 6]], MergeDocumentTests.ranges(two));

    for (const merge of [one, two]) {
      for (const index of [2, 0, 1])
        merge.accept(index, ConflictChoice.Theirs, 10 + index * 10);
      Assert.areEqual("a\nY1\nY2\nY3\ng\n", merge.document.text());
    }
  }

  @TestMethod
  public putsALineBreakBetweenBothSidesWhenTheFirstEndsTheFileWithoutOne(): void {
    const merge = MergeDocument.fromSides("a\nb", "a\nX", "a\nY");

    merge.accept(0, ConflictChoice.Ours, 0);
    Assert.areEqual("a\nX", merge.document.text());
    merge.accept(0, ConflictChoice.BothOursFirst, 10);

    Assert.areEqual("a\nX\nY", merge.document.text());
    Expect.same([new TextSelection(new TextPosition(1, 0))], merge.history.undo()?.toArray());
    Expect.same([new TextSelection(new TextPosition(2, 1))], merge.history.redo()?.toArray());
  }

  @TestMethod
  public startsFromGitsMergedFileWithTheConflictsItsMarkersMark(): void {
    const merge = MergeDocument.fromMarkers("a\n<<<<<<< HEAD\nX\n||||||| base\nb\n=======\nY\n>>>>>>> topic\nc\n");

    Assert.areEqual("a\nb\nc\n", merge.document.text());
    merge.accept(0, ConflictChoice.Theirs, 0);
    Assert.areEqual("a\nY\nc\n", merge.document.text());
  }

  @TestMethod
  public startsAConflictWithAnEmptySideAndNoBaseUnresolvedAndKeepsWhatIsChosenForItThroughUndoAndRedo(): void {
    for (const [ours, theirs, empty, accepted, full] of [
      ["", "Y\n", ConflictChoice.Ours, ConflictState.Ours, ConflictChoice.Theirs],
      ["X\n", "", ConflictChoice.Theirs, ConflictState.Theirs, ConflictChoice.Ours]
    ] as const) {
      const merge = MergeDocument.fromMarkers(`a\n<<<<<<< ours\n${ours}=======\n${theirs}>>>>>>> theirs\nc\n`);
      Assert.areEqual(1, merge.unresolvedCount());
      merge.acceptAll(full, 0);
      Assert.areEqual(`a\n${ours}${theirs}c\n`, merge.document.text());
      merge.history.undo();
      Assert.areEqual(1, merge.unresolvedCount());

      merge.accept(0, empty, 10);
      Assert.areEqual("a\nc\n", merge.document.text());
      Expect.same([accepted, 0], [merge.stateOf(0), merge.unresolvedCount()]);
      merge.history.undo();
      Assert.areEqual(ConflictState.Unresolved, merge.stateOf(0));
      merge.history.redo();
      Assert.areEqual<ConflictState>(accepted, merge.stateOf(0));

      MergeDocumentTests.edit(merge, 20, MergeDocumentTests.replace(merge, 2, 2, "T\n"));
      Assert.areEqual(ConflictState.Edited, merge.stateOf(0));
      merge.reset(0, 30);
      Assert.areEqual(ConflictState.Unresolved, merge.stateOf(0));
      merge.history.undo();
      merge.history.undo();
      Assert.areEqual<ConflictState>(accepted, merge.stateOf(0));
      merge.setConflictText(0, "S\n", 40);
      MergeDocumentTests.edit(merge, 50, MergeDocumentTests.replace(merge, 2, 4, ""));
      Assert.areEqual(ConflictState.Unresolved, merge.stateOf(0));
    }
  }

  @TestMethod
  public givesEachOfTwoConflictsWithNoTextAtOnePlaceTheTextTakenForItAlone(): void {
    for (const [first, second, choice, state] of [
      ["=======\nY\n", "=======\nZ\n", ConflictChoice.Theirs, ConflictState.Theirs],
      ["Y\n=======\n", "Z\n=======\n", ConflictChoice.Ours, ConflictState.Ours]
    ] as const) {
      const text = `a\n<<<<<<< ours\n${first}>>>>>>> theirs\n<<<<<<< ours\n${second}>>>>>>> theirs\nc\n`;
      for (const order of [[0, 1], [1, 0]]) {
        const merge = MergeDocument.fromMarkers(text);
        for (const [time, index] of order.entries()) {
          merge.accept(index, choice, time * 10);
          Expect.same([state, 1 - time], [merge.stateOf(index), merge.unresolvedCount()]);
        }
        MergeDocumentTests.expectBoth(merge, state);
        merge.history.undo();
        Assert.areEqual(1, merge.unresolvedCount());
        merge.history.undo();
        Expect.same([[2, 2], [2, 2]], MergeDocumentTests.ranges(merge));
        Assert.areEqual(2, merge.unresolvedCount());
        merge.history.redo();
        merge.acceptAll(choice, 30);
        MergeDocumentTests.expectBoth(merge, state);
        merge.reset(0, 40);
        Assert.areEqual("a\nZ\nc\n", merge.document.text());
        Expect.same([[2, 2], [2, 4]], MergeDocumentTests.ranges(merge));
        merge.accept(0, choice, 50);
        MergeDocumentTests.expectBoth(merge, state);
      }

      const both = MergeDocument.fromMarkers(text);
      both.acceptAll(choice, 0);
      MergeDocumentTests.expectBoth(both, state);
      both.history.undo();
      Expect.same([[2, 2], [2, 2]], MergeDocumentTests.ranges(both));
      Assert.areEqual(2, both.unresolvedCount());
      both.history.redo();
      MergeDocumentTests.expectBoth(both, state);
    }
  }

  @TestMethod
  public givesATextTypedWhereConflictsWithNoTextStandToTheFirstAndASecondOneToTheNext(): void {
    const block = "<<<<<<< ours\n=======\nY\n>>>>>>> theirs\n";
    const merge = MergeDocument.fromMarkers(`a\n${block}${block}c\n`);

    MergeDocumentTests.edit(merge, 0, MergeDocumentTests.replace(merge, 2, 2, "T\n"));
    Expect.same([[2, 4], [4, 4]], MergeDocumentTests.ranges(merge));
    Expect.same([ConflictState.Edited, ConflictState.Unresolved], [merge.stateOf(0), merge.stateOf(1)]);
    merge.history.undo();
    const three = ["1", "22", "333"].map(t => MergeDocumentTests.replace(merge, 2, 2, t));
    MergeDocumentTests.edit(merge, 10, ...three);

    Assert.areEqual("a\n122333c\n", merge.document.text());
    Expect.same([[2, 3], [3, 5]], MergeDocumentTests.ranges(merge));
  }

  @TestMethod
  public bringsBackTheSuggestionTakenBeforeANewerOneThroughUndoAndRedo(): void {
    for (const first of ["", "R\n"]) {
      const merge = MergeDocument.fromMarkers("a\n<<<<<<< ours\n=======\nY\n>>>>>>> theirs\nc\n");
      merge.setConflictText(0, first, 0);
      merge.setConflictText(0, "S\n", 10);

      merge.history.undo();
      Expect.same([ConflictState.Suggested, 0, first, "S\n"],
        [merge.stateOf(0), merge.unresolvedCount(), merge.conflicts.get(0).chosenSuggestion, merge.conflicts.get(0).suggestion]);
      Assert.areEqual(null, merge.acceptAll(ConflictChoice.Theirs, 20));
      merge.history.redo();
      Expect.same([ConflictState.Suggested, "a\nS\nc\n"], [merge.stateOf(0), merge.document.text()]);
      merge.history.undo();
      merge.history.undo();
      Expect.same([ConflictState.Unresolved, null, "a\nc\n"], [merge.stateOf(0), merge.conflicts.get(0).chosenSuggestion, merge.document.text()]);
      merge.history.redo();

      Expect.same([ConflictState.Suggested, `a\n${first}c\n`], [merge.stateOf(0), merge.document.text()]);
    }
  }

  @TestMethod
  public countsASuggestionWithTheBasesTextAsTakenOnlyWhileItIsThroughUndoRedoAndReset(): void {
    const merge = MergeDocument.fromMarkers("a\n<<<<<<< ours\n=======\nY\n>>>>>>> theirs\nc\n");

    merge.setConflictText(0, "", 0);
    Expect.same([ConflictState.Suggested, 0], [merge.stateOf(0), merge.unresolvedCount()]);
    merge.history.undo();
    Expect.same([ConflictState.Unresolved, 1], [merge.stateOf(0), merge.unresolvedCount()]);
    Assert.areEqual("", merge.conflicts.get(0).suggestion);
    merge.history.redo();
    Assert.areEqual(ConflictState.Suggested, merge.stateOf(0));
    merge.reset(0, 10);
    Assert.areEqual(ConflictState.Unresolved, merge.stateOf(0));
    merge.setConflictText(0, "", 20);
    merge.accept(0, ConflictChoice.Ours, 30);
    Assert.areEqual(ConflictState.Ours, merge.stateOf(0));
    merge.history.undo();
    Assert.areEqual(ConflictState.Suggested, merge.stateOf(0));
    merge.history.undo();
    merge.acceptAll(ConflictChoice.Theirs, 40);

    Assert.areEqual("a\nY\nc\n", merge.document.text());
  }

  @TestMethod
  public readsGitsMergedFileIntoAMergeOrGivesBackTheLineItsMarkersBreakAt(): void {
    const merge = MergeDocument.readMarkers("a\n<<<<<<< HEAD\nX\n=======\nY\n>>>>>>> topic\n");
    const refused = MergeDocument.readMarkers("a\n<<<<<<< HEAD\nX\n");

    Assert.isTrue(merge instanceof MergeDocument);
    Assert.areEqual(1, merge.conflicts.count());
    Assert.isTrue(refused instanceof ConflictMarkersException);
    Assert.areEqual(2, refused.line);
  }

  private static expectBoth(merge: MergeDocument, state: ConflictState): void {
    Assert.areEqual("a\nY\nZ\nc\n", merge.document.text());
    Expect.same([[2, 4], [4, 6]], MergeDocumentTests.ranges(merge));
    Expect.same([state, state], [merge.stateOf(0), merge.stateOf(1)]);
  }

  private static edit(merge: MergeDocument, time: number, ...edits: readonly TextEdit[]): void {
    merge.history.apply(new EditTransaction(new List(edits), EditKind.Other, time, new List<TextSelection>(), new List<TextSelection>()));
  }

  private static replace(merge: MergeDocument, start: number, end: number, text: string): TextEdit {
    return new TextEdit(new TextRange(merge.document.positionAt(start), merge.document.positionAt(end)), text);
  }

  private static look(merge: MergeDocument): readonly unknown[] {
    return [merge.document.text(), MergeDocumentTests.ranges(merge), merge.conflicts.select(t => merge.stateOf(t.index)).toArray()];
  }

  private static ranges(merge: MergeDocument): readonly (readonly number[])[] {
    return merge.conflicts.select(t => [t.start, t.end]).toArray();
  }

  private static twoConflicts(): MergeDocument {
    return MergeDocument.fromSides("a\nb\nc\nd\ne\n", "a\nX1\nc\nX2\ne\n", "a\nY1\nc\nY2\ne\n");
  }

  private static conflicted(): MergeDocument {
    return MergeDocument.fromSides("a\nb\nc\n", "a\nX\nc\n", "a\nY\nc\n");
  }
}
