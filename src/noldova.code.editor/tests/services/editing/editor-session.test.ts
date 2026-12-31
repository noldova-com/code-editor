/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IReadOnlyList, List } from "@noldova/context.collections";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { CommandContext, ConditionValues, CoreCommands, CoreContribution, EditorFeatures, EditorFeatureSet, EditorRegistries, EditorSession, SelectionUnit, TextDocument, TextEdit, TextPosition, TextRange, TextSelection, UndoHistory } from "@noldova/code.editor";

import { Expect } from "../../support/expect.js";
import { HalvedRows } from "../../support/halved-rows.js";
import { HiddenRows } from "../../support/hidden-rows.js";

@TestClass
export class EditorSessionTests {
  @TestMethod
  public startsWithACaretAtTheStartAndPlacesExtendsAndAddsCaretsClampedToTheText(): void {
    const editor = EditorSessionTests.session("abc\nde");
    Expect.same(["0:0>0:0"], EditorSessionTests.shown(editor));

    editor.placeCaret(EditorSessionTests.at(0, 9), false, false);
    Expect.same(["0:3>0:3"], EditorSessionTests.shown(editor));
    editor.placeCaret(EditorSessionTests.at(5, 1), true, false);
    Expect.same(["0:3>1:1"], EditorSessionTests.shown(editor));
    editor.placeCaret(EditorSessionTests.at(0, 1), false, true);
    Expect.same(["0:1>0:1", "0:3>1:1"], EditorSessionTests.shown(editor));
    Expect.same("1:1", `${editor.primary.head.line}:${editor.primary.head.column}`);
  }

  @TestMethod
  public movesItsSelectionsWithAChangeMadeByOtherMeansAndKeepsThemInTheText(): void {
    const editor = EditorSessionTests.session("a\nb1\nb2\nb3\nc d");
    editor.select(new List([new TextSelection(EditorSessionTests.at(2, 1)), new TextSelection(EditorSessionTests.at(4, 2), EditorSessionTests.at(4, 3))]));

    editor.follow(editor.document.apply(new List([new TextEdit(TextRange.of(1, 0, 4, 0), "B\n")])));

    Expect.same(["2:0>2:0", "2:2>2:3"], EditorSessionTests.shown(editor));
    Assert.areEqual("d", editor.selectedText());
  }

  @TestMethod
  public followsOnlyAChangeOfOthersThatMovesASelectionAndLeavesItsOwnEditsUndoAndRedoToTheirFinalSelections(): void {
    const editor = EditorSessionTests.session("one\ntwo");
    const follows: string[] = [];
    editor.document.onChange(t => follows.push(`${editor.follow(t)} ${EditorSessionTests.shown(editor).join()}`));
    editor.select(new List([new TextSelection(EditorSessionTests.at(0, 1))]));

    editor.type("X", 0);
    editor.undo();
    editor.redo();
    editor.document.apply(new List([new TextEdit(TextRange.of(1, 0, 1, 0), "below ")]));
    editor.document.apply(new List([new TextEdit(TextRange.of(0, 0, 0, 0), "above\n")]));

    Expect.same(["false 0:1>0:1", "false 0:2>0:2", "false 0:1>0:1", "false 0:2>0:2", "true 1:2>1:2"], follows);
    Expect.same(["1:2>1:2"], EditorSessionTests.shown(editor));
  }

  @TestMethod
  public movesEveryCaretByCharactersWordsLinesPagesLineEndsAndTheDocumentsEnds(): void {
    const editor = EditorSessionTests.session("one two\nthree\nfour\nfive");
    const moves: readonly string[] = [
      CoreCommands.cursorRight.id, CoreCommands.cursorWordRight.id, CoreCommands.cursorLeft.select.id, CoreCommands.cursorWordLeft.id,
      CoreCommands.cursorEnd.id, CoreCommands.cursorHome.id, CoreCommands.cursorBottom.id, CoreCommands.cursorTop.select.id,
      CoreCommands.cursorPageDown.id, CoreCommands.cursorPageUp.id, CoreCommands.selectAll.id
    ];

    Expect.same(["0:1>0:1", "0:3>0:3", "0:3>0:2", "0:0>0:0", "0:7>0:7", "0:0>0:0", "3:4>3:4", "3:4>0:0", "1:0>1:0", "0:0>0:0", "0:0>3:4"], moves.map(t => {
      Assert.areEqual(true, EditorSessionTests.run(editor, t, 0));

      return EditorSessionTests.shown(editor).join();
    }));
  }

  @TestMethod
  public keepsEachCaretsGoalColumnThroughShorterLinesUntilAnotherMoveOrAMergeOfCarets(): void {
    const editor = EditorSessionTests.session("abcdef\nab\nabcdef\nx");
    editor.placeCaret(EditorSessionTests.at(0, 5), false, false);

    EditorSessionTests.run(editor, CoreCommands.cursorDown.id);
    Expect.same(["1:2>1:2"], EditorSessionTests.shown(editor));
    EditorSessionTests.run(editor, CoreCommands.cursorDown.id);
    Expect.same(["2:5>2:5"], EditorSessionTests.shown(editor));
    EditorSessionTests.run(editor, CoreCommands.cursorLeft.id);
    EditorSessionTests.run(editor, CoreCommands.cursorUp.id);
    EditorSessionTests.run(editor, CoreCommands.cursorUp.id);
    Expect.same(["0:4>0:4"], EditorSessionTests.shown(editor));
    editor.placeCaret(EditorSessionTests.at(1, 0), false, true);
    EditorSessionTests.run(editor, CoreCommands.cursorUp.id);
    EditorSessionTests.run(editor, CoreCommands.cursorDown.id);
    Expect.same(["1:0>1:0"], EditorSessionTests.shown(editor));
  }

  @TestMethod
  public typesBreaksLinesIndentsOutdentsAndDeletesAtEveryCaretUndoesAndRedoesAndCollapsesCaretsWithEscape(): void {
    const editor = EditorSessionTests.session("ab\ncd");
    editor.placeCaret(EditorSessionTests.at(0, 2), false, false);
    editor.placeCaret(EditorSessionTests.at(1, 2), false, true);

    Assert.areEqual(true, editor.type("x", 0));
    Assert.areEqual("abx\ncdx", editor.document.text());
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.deleteLeft.id));
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.deleteWordLeft.id));
    Assert.areEqual("\n", editor.document.text());
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.undo.id));
    Assert.areEqual("abx\ncdx", editor.document.text());
    Expect.same(["0:3>0:3", "1:3>1:3"], EditorSessionTests.shown(editor));
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.redo.id));
    Assert.areEqual("\n", editor.document.text());
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.redo.id));
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.cancelSelection.id));
    Expect.same(["1:0>1:0"], EditorSessionTests.shown(editor));
    Assert.areEqual(false, EditorSessionTests.run(editor, CoreCommands.cancelSelection.id));

    editor.type("q", 0);
    EditorSessionTests.run(editor, CoreCommands.newLine.id);
    EditorSessionTests.run(editor, CoreCommands.indent.id);
    EditorSessionTests.run(editor, CoreCommands.cursorHome.id);
    EditorSessionTests.run(editor, CoreCommands.deleteRight.id);
    EditorSessionTests.run(editor, CoreCommands.deleteWordRight.id);
    EditorSessionTests.run(editor, CoreCommands.outdent.id);
    Assert.areEqual("\nq\n", editor.document.text());
    EditorSessionTests.run(editor, CoreCommands.indent.id);
    EditorSessionTests.run(editor, CoreCommands.outdent.id);
    Assert.areEqual("\nq\n", editor.document.text());
  }

  @TestMethod
  public changesNothingWhenItIndentsLinesWithNoText(): void {
    for (const text of ["\uFEFF\nb", "\n\nb"]) {
      const editor = EditorSessionTests.session(text);
      editor.placeCaret(EditorSessionTests.at(1, 0), true, false);

      Assert.areEqual(true, editor.indent("  ", 0));

      Assert.areEqual(text, editor.document.text());
      Expect.same(["0:0>1:0"], EditorSessionTests.shown(editor));
      Assert.areEqual(null, editor.history.undo());
    }
  }

  @TestMethod
  public bringsTheSelectionBeforeAByteOrderMarkBackWhenItUndoesEnterAndTab(): void {
    const edits: readonly ((editor: EditorSession) => boolean)[] = [t => t.newLine(0), t => t.indent("  ", 0)];
    for (const selection of ["0:0>0:0", "0:0>0:2", "0:2>0:0", "0:0>1:1", "1:1>0:0"])
      for (const edit of edits) {
        const editor = EditorSessionTests.session("\uFEFFab\nc");
        const placeAt: (from: number) => TextPosition = t => EditorSessionTests.at(Number(selection.charAt(t)), Number(selection.charAt(t + 2)));
        editor.select(new List([new TextSelection(placeAt(0), placeAt(4))]));

        edit(editor);
        const after: readonly unknown[] = [editor.document.text(), EditorSessionTests.shown(editor)];
        editor.undo();
        Expect.same(["\uFEFFab\nc", [selection]], [editor.document.text(), EditorSessionTests.shown(editor)]);
        editor.redo();

        Expect.same(after, [editor.document.text(), EditorSessionTests.shown(editor)]);
      }
  }

  @TestMethod
  public movesToColumnZeroAndDeletesToTheLinesStartAndEndThroughTheCommands(): void {
    const editor = EditorSessionTests.session("  ab cd\nef");
    editor.placeCaret(EditorSessionTests.at(0, 5), false, false);

    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.cursorLineStart.select.id));
    Expect.same(["0:5>0:0"], EditorSessionTests.shown(editor));
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.cursorLineStart.id));
    Expect.same(["0:0>0:0"], EditorSessionTests.shown(editor));
    editor.placeCaret(EditorSessionTests.at(0, 5), false, false);
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.deleteAllRight.id));
    Assert.areEqual("  ab \nef", editor.document.text());
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.deleteAllLeft.id));
    Assert.areEqual("\nef", editor.document.text());
    Expect.same(["0:0>0:0"], EditorSessionTests.shown(editor));
  }

  @TestMethod
  public pastesATextAtEveryCaretOrOneLineAtEachWhenTheLinesMatchTheCaretsAndCopiesAndCutsTheSelections(): void {
    const editor = EditorSessionTests.session("ab\r\ncd");
    editor.select(new List([new TextSelection(EditorSessionTests.at(0, 0), EditorSessionTests.at(0, 1)), new TextSelection(EditorSessionTests.at(1, 0), EditorSessionTests.at(1, 1))]));

    Assert.areEqual("a\r\nc", editor.selectedText());
    Assert.areEqual("a\r\nc", editor.cut(0));
    Assert.areEqual("b\r\nd", editor.document.text());
    Assert.areEqual("", editor.cut(0));
    Assert.areEqual(true, editor.paste("1\n2", 0));
    Assert.areEqual("1b\r\n2d", editor.document.text());
    Assert.areEqual(true, editor.paste("xy", 0));
    Assert.areEqual("1xyb\r\n2xyd", editor.document.text());
    Assert.areEqual("", EditorSessionTests.session("ab").selectedText());
    const single = EditorSessionTests.session("ab");
    single.select(new List([new TextSelection(EditorSessionTests.at(0, 0), EditorSessionTests.at(0, 2))]));
    Assert.areEqual("ab", single.selectedText());
    Assert.areEqual(true, single.paste("1\n2", 0));
    Assert.areEqual("1\n2", single.document.text());
  }

  @TestMethod
  public replacesASetOfRangesAsOneUndoableStepAndNothingWhenThereAreNoneOrItIsReadOnly(): void {
    const editor = EditorSessionTests.session("ab ab ab");
    const edits: IReadOnlyList<TextEdit> = new List([new TextEdit(TextRange.of(0, 0, 0, 2), "x"), new TextEdit(TextRange.of(0, 6, 0, 8), "yz")]);

    Assert.areEqual(true, editor.replace(edits, 0));
    Assert.areEqual("x ab yz", editor.document.text());
    Expect.same(["0:1>0:1", "0:7>0:7"], EditorSessionTests.shown(editor));
    Assert.areEqual(false, editor.replace(new List<TextEdit>(), 0));
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.undo.id));
    Assert.areEqual("ab ab ab", editor.document.text());
    editor.readOnly = true;
    Assert.areEqual(false, editor.replace(edits, 0));
    Assert.areEqual("ab ab ab", editor.document.text());
  }

  @TestMethod
  public dropsATextAtAPositionClampedSelectingItAsOneUndoStepAndNothingWhenReadOnly(): void {
    const editor = EditorSessionTests.session("one\ntwo");
    editor.select(new List([new TextSelection(EditorSessionTests.at(0, 1))]));

    Assert.areEqual(true, editor.drop(EditorSessionTests.at(1, 9), "A\nBC", 0));
    Expect.same(["one\ntwoA\nBC", ["1:3>2:2"]], [editor.document.text(), EditorSessionTests.shown(editor)]);
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.undo.id));
    Expect.same(["one\ntwo", ["0:1>0:1"]], [editor.document.text(), EditorSessionTests.shown(editor)]);
    editor.readOnly = true;
    Assert.areEqual(false, editor.drop(EditorSessionTests.at(0, 0), "x", 0));
    Assert.areEqual("one\ntwo", editor.document.text());
  }

  @TestMethod
  public movesARangeOfTextBeforeOrAfterItselfOnItsLineOrAnotherSelectingItThereAsOneUndoStep(): void {
    const editor = EditorSessionTests.session("abcdefgh\nxy");
    const range: TextRange = TextRange.of(0, 2, 0, 5);
    editor.select(new List([new TextSelection(range.start, range.end)]));

    Assert.areEqual(true, editor.moveText(range, EditorSessionTests.at(0, 7), 0));
    Expect.same(["abfgcdeh\nxy", ["0:4>0:7"]], [editor.document.text(), EditorSessionTests.shown(editor)]);
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.undo.id));
    Expect.same(["abcdefgh\nxy", ["0:2>0:5"]], [editor.document.text(), EditorSessionTests.shown(editor)]);
    Assert.areEqual(true, editor.moveText(range, EditorSessionTests.at(0, 0), 0));
    Expect.same(["cdeabfgh\nxy", ["0:0>0:3"]], [editor.document.text(), EditorSessionTests.shown(editor)]);
    Assert.areEqual(true, editor.moveText(TextRange.of(0, 6, 1, 1), EditorSessionTests.at(0, 1), 0));
    Expect.same(["cgh\nxdeabfy", ["0:1>1:1"]], [editor.document.text(), EditorSessionTests.shown(editor)]);
    Assert.areEqual(true, editor.moveText(TextRange.of(0, 0, 0, 2), EditorSessionTests.at(1, 9), 0));
    Expect.same(["h\nxdeabfycg", ["1:7>1:9"]], [editor.document.text(), EditorSessionTests.shown(editor)]);
    Assert.areEqual(true, editor.moveText(TextRange.of(1, 1, 1, 4), EditorSessionTests.at(1, 2), 0));
    Assert.areEqual("h\nxdeabfycg", editor.document.text());
  }

  @TestMethod
  public movesEveryCaretByTheRowsAViewDrawsKeepingItsGoalAndGoesBackToLinesWithoutThem(): void {
    const editor = EditorSessionTests.session("abcdefgh\nab\nabcdefgh");
    editor.caretRows = new HalvedRows();
    editor.placeCaret(EditorSessionTests.at(0, 3), false, false);

    EditorSessionTests.run(editor, CoreCommands.cursorDown.id);
    Expect.same(["0:7>0:7"], EditorSessionTests.shown(editor));
    EditorSessionTests.run(editor, CoreCommands.cursorDown.id);
    Expect.same(["1:2>1:2"], EditorSessionTests.shown(editor));
    EditorSessionTests.run(editor, CoreCommands.cursorDown.id);
    Expect.same(["2:3>2:3"], EditorSessionTests.shown(editor));
    EditorSessionTests.run(editor, CoreCommands.cursorDown.select.id);
    Expect.same(["2:3>2:7"], EditorSessionTests.shown(editor));
    editor.caretRows = null;
    EditorSessionTests.run(editor, CoreCommands.cursorUp.id);
    Expect.same(["1:2>1:2"], EditorSessionTests.shown(editor));
  }

  @TestMethod
  public movesACaretPastTheLinesAViewHidesAndKeepsASelectionsAnchor(): void {
    const editor = EditorSessionTests.session("ab\ncd\nef");
    editor.caretRows = new HiddenRows();
    editor.placeCaret(EditorSessionTests.at(0, 2), false, false);

    EditorSessionTests.run(editor, CoreCommands.cursorRight.id);
    Expect.same(["2:0>2:0"], EditorSessionTests.shown(editor));
    EditorSessionTests.run(editor, CoreCommands.cursorLeft.id);
    Expect.same(["0:2>0:2"], EditorSessionTests.shown(editor));
    EditorSessionTests.run(editor, CoreCommands.cursorRight.select.id);
    Expect.same(["0:2>2:0"], EditorSessionTests.shown(editor));
  }

  @TestMethod
  public movesButDoesntEditUndoOrCutWhenReadOnly(): void {
    const editor = EditorSessionTests.session("ab");
    editor.type("x", 0);
    editor.readOnly = true;
    editor.select(new List([new TextSelection(EditorSessionTests.at(0, 0), EditorSessionTests.at(0, 2))]));

    Assert.areEqual(false, editor.type("y", 0));
    Assert.areEqual(false, EditorSessionTests.run(editor, CoreCommands.deleteLeft.id));
    Assert.areEqual("xa", editor.cut(0));
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.undo.id));
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.redo.id));
    Assert.areEqual("xab", editor.document.text());
    Assert.areEqual(true, EditorSessionTests.run(editor, CoreCommands.cursorRight.id));
  }

  @TestMethod
  public selectsFromAWordOrLineToTheOneAtAPositionBothWaysKeepingTheFirst(): void {
    const editor = EditorSessionTests.session("one two three\nfour\nfive six");
    const select = (unit: SelectionUnit, from: TextPosition, to: TextPosition): string => {
      editor.selectUnits(unit, editor.unitAt(unit, from), to, new List<TextSelection>());

      return EditorSessionTests.shown(editor).join();
    };
    const at = EditorSessionTests.at;

    Expect.same(["0:4>0:7", "0:4>0:13", "0:4>1:4", "0:7>0:0", "2:5>2:8"], [
      select(SelectionUnit.Word, at(0, 5), at(0, 4)), select(SelectionUnit.Word, at(0, 5), at(0, 9)), select(SelectionUnit.Word, at(0, 5), at(1, 2)),
      select(SelectionUnit.Word, at(0, 5), at(0, 1)), select(SelectionUnit.Word, at(9, 9), at(9, 9))
    ]);
    Expect.same(["1:0>2:0", "1:0>2:8", "2:0>0:0", "2:0>2:8"], [
      select(SelectionUnit.Line, at(1, 3), at(1, 0)), select(SelectionUnit.Line, at(1, 3), at(2, 1)), select(SelectionUnit.Line, at(1, 3), at(0, 5)),
      select(SelectionUnit.Line, at(2, 3), at(2, 3))
    ]);
  }

  @TestMethod
  public selectsUnitsBesideKeptSelectionsAndFromAPlaceWithNoUnitOfItsOwn(): void {
    const editor = EditorSessionTests.session("one two three\nfour");
    const at = EditorSessionTests.at;

    editor.selectUnits(SelectionUnit.Word, editor.unitAt(SelectionUnit.Word, at(1, 0)), at(1, 0), new List([new TextSelection(at(0, 1))]));
    Expect.same(["0:1>0:1", "1:0>1:4"], EditorSessionTests.shown(editor));
    editor.selectUnits(SelectionUnit.Word, new TextRange(at(0, 5), at(0, 5)), at(0, 9), new List<TextSelection>());
    Expect.same(["0:5>0:13"], EditorSessionTests.shown(editor));
    editor.selectUnits(SelectionUnit.Word, new TextRange(at(0, 5), at(0, 5)), at(0, 1), new List<TextSelection>());
    Expect.same(["0:5>0:0"], EditorSessionTests.shown(editor));
  }

  @TestMethod
  public selectsALineToTheNextOneInViewPastTheLinesAViewHides(): void {
    const editor = EditorSessionTests.session("ab\ncd\nef");
    editor.caretRows = new HiddenRows();
    const { start, end } = editor.unitAt(SelectionUnit.Line, EditorSessionTests.at(0, 1));

    Expect.same([0, 0, 2, 0], [start.line, start.column, end.line, end.column]);
  }

  @TestMethod
  public selectsALineToTheDocumentsEndWhenAViewHidesAllThatFollows(): void {
    const editor = EditorSessionTests.session("ab\nhead\nin\nlast");
    const at = EditorSessionTests.at;
    const linesOf = (standOf: (position: TextPosition) => TextPosition): readonly string[] => {
      editor.caretRows = { goalOf: t => t.column, moved: t => t, standOf };

      return [0, 1, 2, 3].map(t => {
        const { start, end } = editor.unitAt(SelectionUnit.Line, at(t, 1));

        return `${start.line}:${start.column}-${end.line}:${end.column}`;
      });
    };

    Expect.same(["0:0-1:0", "1:0-3:4", "2:0-3:4", "3:0-3:4"], linesOf(t => t.line > 1 ? at(1, 4) : t));
    Expect.same(["0:0-1:0", "1:0-3:4", "2:0-3:4", "3:0-3:4"], linesOf(t => t.line > 1 ? at(4, 0) : t));
    Expect.same(["0:0-1:0", "1:0-2:0", "2:0-3:0", "3:0-3:4"], linesOf(t => at(t.line, 1)));
  }

  @TestMethod
  public asksAViewOnlyAboutLinesTheDocumentHasWhenItSelectsALine(): void {
    const linesOf = (text: string): readonly string[] => {
      const editor = EditorSessionTests.session(text);
      editor.caretRows = {
        goalOf: t => t.column, moved: t => t, standOf: t => {
          if (t.line >= editor.document.lineCount)
            throw new Error(`Line ${t.line} isn't in the document.`);
          return t;
        }
      };

      return Array.from({ length: editor.document.lineCount }, (_, i) => {
        const { start, end } = editor.unitAt(SelectionUnit.Line, EditorSessionTests.at(i, 0));

        return `${start.line}:${start.column}-${end.line}:${end.column}`;
      });
    };

    Expect.same([["0:0-0:0"], ["0:0-0:3"], ["0:0-1:0", "1:0-1:0"]], [linesOf(""), linesOf("one"), linesOf("ab\n")]);
  }

  @TestMethod
  public selectsToAPositionItselfWhereThereIsNoUnit(): void {
    const editor = EditorSessionTests.session("one two\nthree four\nfive");
    const at = EditorSessionTests.at;
    const select = (to: TextPosition): string => {
      editor.selectUnits(null, editor.unitAt(SelectionUnit.Word, at(1, 7)), to, new List<TextSelection>());

      return EditorSessionTests.shown(editor).join();
    };

    Expect.same(["1:6>2:0", "1:10>1:0", "1:6>1:10", "1:6>2:4"], [select(at(2, 0)), select(at(1, 0)), select(at(1, 8)), select(at(9, 9))]);
  }

  @TestMethod
  public endsAnUndoStepWhenAWordIsSelected(): void {
    const editor = EditorSessionTests.session("");
    editor.type("a", 0);
    editor.selectUnits(SelectionUnit.Word, editor.unitAt(SelectionUnit.Word, EditorSessionTests.at(0, 0)), EditorSessionTests.at(0, 0), new List<TextSelection>());
    editor.placeCaret(EditorSessionTests.at(0, 1), false, false);
    editor.type("b", 1);
    editor.undo();

    Assert.areEqual("a", editor.document.text());
  }

  private static session(text: string): EditorSession {
    const document = TextDocument.fromText(text);

    return new EditorSession(document, new UndoHistory(document));
  }

  private static at(line: number, column: number): TextPosition {
    return new TextPosition(line, column);
  }

  private static shown(editor: EditorSession): readonly string[] {
    return editor.selections.select(t => `${t.anchor.line}:${t.anchor.column}>${t.head.line}:${t.head.column}`).toArray();
  }

  private static run(editor: EditorSession, command: string, pageLines: number = 10): boolean {
    const registries: EditorRegistries = new EditorRegistries();
    registries.add(new CoreContribution());
    const features: EditorFeatureSet = new EditorFeatureSet();
    features.provide(EditorFeatures.session, editor);
    const context: CommandContext = new CommandContext(registries, new ConditionValues(registries.conditions), features, null, 0, pageLines);

    return registries.commands.run(command, context);
  }
}
