/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type IReadOnlyList, List } from "@noldova/context.collections";

import { EditKind } from "../../enums/edit-kind.js";
import { SelectionUnit } from "../../enums/selection-unit.js";
import type { ICaretRows } from "../../interfaces/i-caret-rows.js";
import type { EditTransaction } from "../../models/editing/edit-transaction.js";
import { LineSplit } from "../../models/text/line-split.js";
import type { TextChange } from "../../models/text/text-change.js";
import type { TextDocument } from "../../models/text/text-document.js";
import { TextPosition } from "../../models/text/text-position.js";
import { TextRange } from "../../models/text/text-range.js";
import type { TextEdit } from "../../models/text/text-edit.js";
import { TextSelection } from "../../models/text/text-selection.js";
import { Resources } from "../../resources.js";
import { SelectionMoves } from "../commands/selection-moves.js";
import { TextEditing } from "./text-editing.js";
import type { UndoHistory } from "./undo-history.js";

export class EditorSession {
  public readonly document: TextDocument;
  public readonly history: UndoHistory;
  public readOnly: boolean = false;
  public caretRows: ICaretRows | null = null;
  private current: IReadOnlyList<TextSelection> = new List<TextSelection>([new TextSelection(new TextPosition(0, 0))]);
  private goalColumns: IReadOnlyList<number> | null = null;
  private isEditing: boolean = false;

  public constructor(document: TextDocument, history: UndoHistory) {
    this.document = document;
    this.history = history;
  }

  public get selections(): IReadOnlyList<TextSelection> {
    return this.current;
  }

  public get primary(): TextSelection {
    return this.current.get(this.current.count() - 1);
  }

  public select(selections: IReadOnlyList<TextSelection>): void {
    this.current = SelectionMoves.merge(selections.select(t => this.clamp(t)).toList());
    this.goalColumns = null;
  }

  // An edit of the session's own sets its final selections itself, once the document told its listeners.
  public follow(change: TextChange): boolean {
    if (this.isEditing)
      return false;
    const moved: IReadOnlyList<TextSelection> = this.current.select(t => new TextSelection(change.map(t.anchor), change.map(t.head))).toList();
    if (TextSelection.allEqual(this.current, moved))
      return false;
    this.select(moved);

    return true;
  }

  public placeCaret(position: TextPosition, extend: boolean, add: boolean): void {
    const clamped: TextPosition = this.clampPosition(position);
    this.history.seal();
    this.select(new List<TextSelection>(add ? [...this.current, new TextSelection(clamped)] : [new TextSelection(extend ? this.primary.anchor : clamped, clamped)]));
  }

  public unitAt(unit: SelectionUnit, position: TextPosition): TextRange {
    const { line, column }: TextPosition = this.clampPosition(position);
    if (unit === SelectionUnit.Word)
      return SelectionMoves.wordAt(this.document, new TextPosition(line, column));
    const count: number = this.document.lineCount;
    const below: number = line + 1;
    const next: number = below < count ? this.caretRows?.standOf?.(new TextPosition(below, 0), true).line ?? below : count;

    return new TextRange(new TextPosition(line, 0), next > line && next < count ? new TextPosition(next, 0) : SelectionMoves.all(this.document).head);
  }

  public selectUnits(unit: SelectionUnit | null, from: TextRange, to: TextPosition, kept: IReadOnlyList<TextSelection>): void {
    const place: TextPosition = this.clampPosition(to);
    const { start, end }: TextRange = Object.isNull(unit) ? new TextRange(place, place) : this.unitAt(unit, place);
    const selection: TextSelection = place.compareTo(from.start) < 0 ? new TextSelection(from.end, start)
      : new TextSelection(from.start, end.compareTo(from.end) > 0 ? end : from.end);
    this.history.seal();
    this.select(new List<TextSelection>([...kept, selection]));
  }

  public moveLeft(extend: boolean, word: boolean): boolean {
    return this.move(t => SelectionMoves.left(this.document, t, extend, word), false);
  }

  public moveRight(extend: boolean, word: boolean): boolean {
    return this.move(t => SelectionMoves.right(this.document, t, extend, word), true);
  }

  public moveLines(lines: number, extend: boolean): boolean {
    const rows: ICaretRows | null = this.caretRows;
    const goals: IReadOnlyList<number> = this.goalColumns ?? this.current.select(t => rows?.goalOf(t.head) ?? t.head.column).toList();
    this.current = SelectionMoves.merge(this.current.select((t, i) => Object.isNull(rows)
      ? SelectionMoves.vertical(this.document, t, lines, goals.get(i), extend)
      : this.movedTo(t, rows.moved(t.head, lines, goals.get(i)), extend)).toList());
    this.goalColumns = this.current.count() === goals.count() ? goals : null;

    return true;
  }

  public moveLineStart(extend: boolean): boolean {
    return this.move(t => SelectionMoves.lineStart(this.document, t, extend), false);
  }

  public moveLineEnd(extend: boolean): boolean {
    return this.move(t => SelectionMoves.lineEnd(this.document, t, extend), true);
  }

  public moveLineFirstColumn(extend: boolean): boolean {
    return this.move(t => SelectionMoves.lineFirstColumn(t, extend), false);
  }

  public moveDocumentStart(extend: boolean): boolean {
    return this.move(t => SelectionMoves.documentStart(t, extend), false);
  }

  public moveDocumentEnd(extend: boolean): boolean {
    return this.move(t => SelectionMoves.documentEnd(this.document, t, extend), true);
  }

  public selectAll(): boolean {
    this.select(new List<TextSelection>([SelectionMoves.all(this.document)]));

    return true;
  }

  public collapse(): boolean {
    if (this.current.count() === 1 && this.primary.anchor.equals(this.primary.head))
      return false;
    this.select(new List<TextSelection>([new TextSelection(this.primary.head)]));

    return true;
  }

  public deleteBackward(word: boolean, time: number): boolean {
    return this.apply(TextEditing.deleteBackward(this.document, this.current, word, time));
  }

  public deleteForward(word: boolean, time: number): boolean {
    return this.apply(TextEditing.deleteForward(this.document, this.current, word, time));
  }

  public deleteToLineStart(time: number): boolean {
    return this.apply(TextEditing.deleteToLineStart(this.document, this.current, time));
  }

  public deleteToLineEnd(time: number): boolean {
    return this.apply(TextEditing.deleteToLineEnd(this.document, this.current, time));
  }

  public newLine(time: number): boolean {
    return this.apply(TextEditing.newLine(this.document, this.current, time));
  }

  public indent(unit: string, time: number): boolean {
    return this.apply(TextEditing.indent(this.document, this.current, unit, time));
  }

  public outdent(unit: string, time: number): boolean {
    return this.apply(TextEditing.outdent(this.document, this.current, unit, time));
  }

  public undo(): boolean {
    return this.restore(this.readOnly ? null : this.edit(() => this.history.undo()));
  }

  public redo(): boolean {
    return this.restore(this.readOnly ? null : this.edit(() => this.history.redo()));
  }

  public type(text: string, time: number): boolean {
    return this.apply(TextEditing.insert(this.current, text, EditKind.Typing, time));
  }

  public paste(text: string, time: number): boolean {
    if (this.current.count() > 1) {
      const { texts }: LineSplit = LineSplit.of(text);
      if (texts.count() === this.current.count())
        return this.apply(TextEditing.insertEach(this.current, texts, time));
    }

    return this.apply(TextEditing.insert(this.current, text, EditKind.Other, time));
  }

  public replace(edits: IReadOnlyList<TextEdit>, time: number): boolean {
    if (edits.count() === 0)
      return false;

    return this.apply(TextEditing.insertEach(edits.select(t => new TextSelection(t.range.start, t.range.end)).toList(), edits.select(t => t.text).toList(), time));
  }

  public drop(position: TextPosition, text: string, time: number): boolean {
    return this.apply(TextEditing.drop(this.current, this.clampPosition(position), text, time));
  }

  public moveText(range: TextRange, position: TextPosition, time: number): boolean {
    return this.apply(TextEditing.move(this.document, this.current, range, this.clampPosition(position), time));
  }

  public selectedText(): string {
    return this.current
      .where(t => !t.anchor.equals(t.head))
      .select(t => this.document.textIn(new TextRange(SelectionMoves.startOf(t), SelectionMoves.endOf(t))))
      .toArray()
      .join(this.document.lineEnding(0) || Resources.defaultLineBreak);
  }

  public cut(time: number): string {
    const text: string = this.selectedText();
    if (!String.isNullOrEmpty(text) && !this.readOnly)
      this.apply(TextEditing.insert(this.current, String.empty, EditKind.Other, time));

    return text;
  }

  private apply(transaction: EditTransaction | null): boolean {
    if (this.readOnly)
      return false;
    if (!Object.isNull(transaction)) {
      this.edit(() => this.history.apply(transaction));
      this.select(transaction.selectionsAfter);
    }

    return true;
  }

  private edit<T>(make: () => T): T {
    this.isEditing = true;
    try {
      return make();
    }
    finally {
      this.isEditing = false;
    }
  }

  private move(to: (selection: TextSelection) => TextSelection, isForward: boolean): boolean {
    this.select(this.current.select(t => this.standing(to(t), isForward)).toList());

    return true;
  }

  private standing(selection: TextSelection, isForward: boolean): TextSelection {
    const head: TextPosition = this.caretRows?.standOf?.(selection.head, isForward) ?? selection.head;

    return head.equals(selection.head) ? selection : new TextSelection(selection.anchor.equals(selection.head) ? head : selection.anchor, head);
  }

  private restore(selections: IReadOnlyList<TextSelection> | null): boolean {
    if (!Object.isNull(selections))
      this.select(selections);

    return true;
  }

  private clamp(selection: TextSelection): TextSelection {
    return new TextSelection(this.clampPosition(selection.anchor), this.clampPosition(selection.head));
  }

  private movedTo(selection: TextSelection, head: TextPosition, extend: boolean): TextSelection {
    const clamped: TextPosition = this.clampPosition(head);

    return new TextSelection(extend ? selection.anchor : clamped, clamped);
  }

  private clampPosition(position: TextPosition): TextPosition {
    const line: number = Math.min(position.line, this.document.lineCount - 1);

    return SelectionMoves.columnIn(this.document, line, position.column);
  }
}
