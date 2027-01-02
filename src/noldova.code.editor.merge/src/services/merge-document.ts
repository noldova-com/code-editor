/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type AppliedEdit, EditKind, EditTransaction, LineSplit, type TextChange, TextDocument, TextEdit, TextPosition, TextRange, TextSelection, UndoHistory } from "@noldova/code.editor";
import { type IReadOnlyList, List } from "@noldova/context.collections";
import { Merge3, MergeRegionKind } from "@noldova/diff";

import { ConflictChoice } from "../enums/conflict-choice.js";
import { ConflictState } from "../enums/conflict-state.js";
import { ConflictMarkersException } from "../exceptions/conflict-markers.exception.js";
import { ConflictPlace } from "../models/conflict-place.js";
import { MergeConflict } from "../models/merge-conflict.js";
import { MergeStart } from "../models/merge-start.js";
import { ConflictMarkers } from "./conflict-markers.js";

export class MergeDocument {
  public readonly document: TextDocument;
  public readonly history: UndoHistory;
  private readonly conflictList: IReadOnlyList<MergeConflict>;
  private readonly placesBefore: WeakMap<TextChange, ReadonlyMap<number, ConflictPlace>> = new WeakMap<TextChange, ReadonlyMap<number, ConflictPlace>>();
  private deciding: ReadonlySet<number> = new Set<number>();
  private decided: ConflictChoice | null = null;
  private decidedSuggestion: string | null = null;

  private constructor(start: MergeStart) {
    this.document = TextDocument.fromText(start.text);
    this.history = new UndoHistory(this.document);
    this.conflictList = start.conflicts;
    this.document.onChange((t, u) => this.follow(t, u));
  }

  public static fromSides(base: string, ours: string, theirs: string): MergeDocument {
    const baseLines: readonly string[] = MergeDocument.lines(base);
    const oursLines: readonly string[] = MergeDocument.lines(ours);
    const theirsLines: readonly string[] = MergeDocument.lines(theirs);
    const parts: string[] = [];
    const conflicts: List<MergeConflict> = new List<MergeConflict>();
    let offset: number = 0;
    for (const region of Merge3.lines(baseLines, oursLines, theirsLines)) {
      const baseText: string = baseLines.slice(region.baseStart, region.baseEnd).join(String.empty);
      const oursText: string = oursLines.slice(region.oursStart, region.oursEnd).join(String.empty);
      const theirsText: string = theirsLines.slice(region.theirsStart, region.theirsEnd).join(String.empty);
      if (region.kind === MergeRegionKind.Conflict)
        conflicts.add(new MergeConflict(conflicts.count(), baseText, oursText, theirsText, offset, offset + baseText.length));
      const text: string = region.kind === MergeRegionKind.Theirs ? theirsText : region.kind === MergeRegionKind.Conflict ? baseText : oursText;
      parts.push(text);
      offset += text.length;
    }

    return new MergeDocument(new MergeStart(parts.join(String.empty), conflicts));
  }

  public static fromMarkers(merged: string): MergeDocument {
    return new MergeDocument(ConflictMarkers.parse(merged));
  }

  public static readMarkers(merged: string): MergeDocument | ConflictMarkersException {
    const start: MergeStart | ConflictMarkersException = ConflictMarkers.read(merged);

    return start instanceof ConflictMarkersException ? start : new MergeDocument(start);
  }

  public get conflicts(): IReadOnlyList<MergeConflict> {
    return this.conflictList;
  }

  public conflictText(index: number): string {
    const conflict: MergeConflict = this.conflictList.get(index);

    return this.document.textBetween(conflict.start, conflict.end);
  }

  public stateOf(index: number): ConflictState {
    return this.conflictList.get(index).stateFor(this.conflictText(index));
  }

  public unresolvedCount(): number {
    return this.conflictList.count(t => this.stateOf(t.index) === ConflictState.Unresolved);
  }

  public conflictAt(offset: number): number | null {
    return this.conflictList.firstOrDefault(t => t.start <= offset && offset <= t.end)?.index ?? null;
  }

  public accept(index: number, choice: ConflictChoice, time: number): TextChange {
    return this.replace(this.conflictList.get(index), this.conflictList.get(index).choiceText(choice), choice, null, time);
  }

  public acceptAll(choice: ConflictChoice, time: number): TextChange | null {
    const open: IReadOnlyList<MergeConflict> = this.conflictList.where(t => this.stateOf(t.index) === ConflictState.Unresolved).toList();
    if (!open.any())
      return null;
    const edits: IReadOnlyList<TextEdit> = open.select(t => new TextEdit(new TextRange(this.document.positionAt(t.start), this.document.positionAt(t.end)), t.choiceText(choice))).toList();
    const caret: TextPosition = this.document.positionAt(open.get(0).start);

    return this.decide(open, choice, null, new EditTransaction(edits, EditKind.Other, time, new List([new TextSelection(caret)]), new List([new TextSelection(caret)])));
  }

  public setConflictText(index: number, text: string, time: number): TextChange {
    const conflict: MergeConflict = this.conflictList.get(index);
    conflict.suggest(text);

    return this.replace(conflict, text, null, text, time);
  }

  public reset(index: number, time: number): TextChange {
    const conflict: MergeConflict = this.conflictList.get(index);

    return this.replace(conflict, conflict.base, null, null, time);
  }

  private replace(conflict: MergeConflict, text: string, choice: ConflictChoice | null, suggestion: string | null, time: number): TextChange {
    const range: TextRange = new TextRange(this.document.positionAt(conflict.start), this.document.positionAt(conflict.end));
    const inserted: LineSplit = LineSplit.of(text);
    const count: number = inserted.texts.count();
    const last: string = inserted.texts.get(count - 1);
    const end: TextPosition = count === 1
      ? new TextPosition(range.start.line, range.start.column + last.length)
      : new TextPosition(range.start.line + count - 1, last.length);

    return this.decide(new List([conflict]), choice, suggestion,
      new EditTransaction(new List([new TextEdit(range, text)]), EditKind.Other, time, new List([new TextSelection(range.start)]), new List([new TextSelection(end)])));
  }

  private decide(conflicts: IReadOnlyList<MergeConflict>, choice: ConflictChoice | null, suggestion: string | null, transaction: EditTransaction): TextChange {
    this.deciding = new Set<number>(conflicts.select(t => t.index));
    this.decided = choice;
    this.decidedSuggestion = suggestion;
    try {
      return this.history.apply(transaction);
    }
    finally {
      this.deciding = new Set<number>();
    }
  }

  // Taking back a deletion inserts its text again, which doesn't say where the conflicts in it were, and an accepted side can be the text
  // the conflict already had, so a change keeps the range and the choice, or the suggestion taken, each conflict it touches had before it.
  private follow(change: TextChange, reverted: TextChange | null): void {
    const before: ReadonlyMap<number, ConflictPlace> | undefined = Object.isNull(reverted) ? undefined : this.placesBefore.get(reverted);
    const touched: Map<number, ConflictPlace> = new Map<number, ConflictPlace>();
    const takers: ReadonlyMap<AppliedEdit, number> = this.takersOf(change.edits);
    const owners: ReadonlyMap<AppliedEdit, number> = this.ownersOf(change.edits);
    for (const conflict of this.conflictList) {
      const start: number = conflict.start;
      const end: number = conflict.end;
      if (change.edits.any(t => t.oldOffset <= end && start <= t.oldOffset + t.oldLength))
        touched.set(conflict.index, new ConflictPlace(start, end, conflict.choice, conflict.chosenSuggestion));
      const isDecided: boolean = this.deciding.has(conflict.index);
      const place: ConflictPlace = before?.get(conflict.index) ?? new ConflictPlace(MergeDocument.mapStart(conflict, change.edits, takers, owners),
        MergeDocument.mapEnd(conflict, change.edits, takers), isDecided ? this.decided : conflict.choice, isDecided ? this.decidedSuggestion : conflict.chosenSuggestion);
      conflict.moveTo(place.start, place.end);
      if (Object.isNull(place.chosenSuggestion))
        conflict.choose(place.choice);
      else
        conflict.chooseSuggestion(place.chosenSuggestion);
    }
    this.placesBefore.set(change, touched);
  }

  // Several conflicts with no text can stand at one place, so a text put there goes to one of them: the one decided, or else the first.
  private takersOf(edits: IReadOnlyList<AppliedEdit>): ReadonlyMap<AppliedEdit, number> {
    const takers: Map<AppliedEdit, number> = new Map<AppliedEdit, number>();
    let last: number = -1;
    for (const edit of edits.where(t => t.oldLength === 0)) {
      const taker: MergeConflict | undefined = this.conflictList.firstOrDefault(t => t.index > last && t.start === edit.oldOffset && t.end === edit.oldOffset
        && (this.deciding.size === 0 || this.deciding.has(t.index)));
      if (Object.isUndefined(taker))
        continue;
      takers.set(edit, taker.index);
      last = taker.index;
    }

    return takers;
  }

  // A text that replaces parts of several conflicts belongs to the first of them, so that no text has two conflicts that each replace it.
  private ownersOf(edits: IReadOnlyList<AppliedEdit>): ReadonlyMap<AppliedEdit, number> {
    const owners: Map<AppliedEdit, number> = new Map<AppliedEdit, number>();
    for (const edit of edits) {
      const owner: MergeConflict | undefined = this.conflictList.firstOrDefault(t => edit.oldOffset < t.end && t.start < edit.oldOffset + edit.oldLength);
      if (!Object.isUndefined(owner))
        owners.set(edit, owner.index);
    }

    return owners;
  }

  // A text no conflict takes goes after all that stand at its place.
  private static takerOf(edit: AppliedEdit, takers: ReadonlyMap<AppliedEdit, number>): number {
    return takers.get(edit) ?? Number.POSITIVE_INFINITY;
  }

  private static mapStart(conflict: MergeConflict, edits: IReadOnlyList<AppliedEdit>, takers: ReadonlyMap<AppliedEdit, number>,
    owners: ReadonlyMap<AppliedEdit, number>): number {
    const position: number = conflict.start;
    const isEmpty: boolean = position === conflict.end;
    let delta: number = 0;
    for (const edit of edits) {
      const end: number = edit.oldOffset + edit.oldLength;
      if (end < position || (end === position && (edit.oldLength > 0 || !isEmpty || MergeDocument.takerOf(edit, takers) < conflict.index)))
        delta += edit.length - edit.oldLength;
      else if (edit.oldOffset < position)
        return edit.oldOffset + delta + (owners.get(edit) === conflict.index ? 0 : edit.length);
      else
        break;
    }

    return position + delta;
  }

  private static mapEnd(conflict: MergeConflict, edits: IReadOnlyList<AppliedEdit>, takers: ReadonlyMap<AppliedEdit, number>): number {
    const position: number = conflict.end;
    const isEmpty: boolean = position === conflict.start;
    let delta: number = 0;
    for (const edit of edits) {
      const end: number = edit.oldOffset + edit.oldLength;
      if (end < position || (end === position && (edit.oldLength > 0 || (isEmpty && MergeDocument.takerOf(edit, takers) <= conflict.index))))
        delta += edit.length - edit.oldLength;
      else if (edit.oldOffset < position)
        return edit.oldOffset + delta + edit.length;
      else
        break;
    }

    return position + delta;
  }

  private static lines(text: string): readonly string[] {
    const split: LineSplit = LineSplit.of(text);
    const lines: string[] = split.texts.select((t, i) => t + split.endings.get(i)).toArray();

    return lines.at(-1) === String.empty ? lines.slice(0, -1) : lines;
  }
}
