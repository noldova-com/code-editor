/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DiffSpan, EditorRegistries, IBackgroundJob, IBackgroundRunner, IDiffAlgorithm, IEditorContribution, IMessageScope, SlicedRunner, TextDocument, TextRange } from "@noldova/code.editor";
import type { IReadOnlyList } from "@noldova/context.collections";
import { Exception } from "@noldova/context.exceptions";

/**
 * Names one side of a two-document comparison.
 */
export declare enum DiffSide {
  /**
   * The original, left-hand document.
   */
  Original = "Original",
  /**
   * The modified, right-hand document.
   */
  Modified = "Modified"
}

/**
 * The words and signs that differ inside one changed block of lines, on each
 * side of a comparison.
 *
 * @remarks
 * {@link DocumentDiff} produces it for a {@link LineChange}. Both lists are
 * empty when either side of the block has no lines, when the block is too large
 * for a comparison by word, and when only its whitespace changed. A line with
 * more than half of its words and signs changed has no range either.
 */
export declare class ChangeRanges {
  /**
   * The ranges in the original document that were removed or replaced, in
   * document order.
   */
  readonly original: IReadOnlyList<TextRange>;
  /**
   * The ranges in the modified document that were inserted or replaced, in
   * document order.
   */
  readonly modified: IReadOnlyList<TextRange>;
  /**
   * Creates a pair of range lists. The lists are stored as given, not copied.
   *
   * @param original The changed ranges in the original document.
   * @param modified The changed ranges in the modified document.
   * @example
   * ```ts
   * import { TextRange } from "@noldova/code.editor";
   * import { ChangeRanges } from "@noldova/code.editor.diff";
   * import { List } from "@noldova/context.collections";
   *
   * const ranges = new ChangeRanges(new List([TextRange.of(0, 4, 0, 7)]), new List([TextRange.of(0, 4, 0, 9)]));
   * ranges.modified.count(); // 1
   * ```
   */
  constructor(original: IReadOnlyList<TextRange>, modified: IReadOnlyList<TextRange>);
}

/**
 * Two lines of a changed block that belong together, one on each side: the
 * same line with some of its words changed. A view lines them up.
 *
 * @example
 * ```ts
 * import { LineAnchor } from "@noldova/code.editor.diff";
 *
 * new LineAnchor(4, 6).modified; // 6
 * ```
 */
export declare class LineAnchor {
  /**
   * The original line, zero-based.
   */
  readonly original: number;
  /**
   * The modified line, zero-based.
   */
  readonly modified: number;
  /**
   * Creates an anchor. The values are stored as given, not checked.
   *
   * @param original The original line, zero-based.
   * @param modified The modified line, zero-based.
   * @example
   * ```ts
   * import { LineAnchor } from "@noldova/code.editor.diff";
   *
   * new LineAnchor(4, 6).original; // 4
   * ```
   */
  constructor(original: number, modified: number);
  /**
   * Gives the anchor's line on one side.
   *
   * @param side The side to read.
   * @returns The original line for {@link DiffSide.Original}, otherwise the
   * modified line.
   * @example
   * ```ts
   * import { DiffSide, LineAnchor } from "@noldova/code.editor.diff";
   *
   * new LineAnchor(4, 6).on(DiffSide.Modified); // 6
   * ```
   */
  on(side: DiffSide): number;
  /**
   * Gives the anchor with its line on one side moved.
   *
   * @param lines The lines to move it by, negative to move it up.
   * @param side The side whose line moves.
   * @returns The moved anchor; this one stays as it is.
   * @example
   * ```ts
   * import { DiffSide, LineAnchor } from "@noldova/code.editor.diff";
   *
   * new LineAnchor(4, 6).movedBy(2, DiffSide.Original).original; // 6
   * ```
   */
  movedBy(lines: number, side: DiffSide): LineAnchor;
}

/**
 * One changed block of lines between an original and a modified document.
 *
 * @remarks
 * Lines are zero-based and each end is exclusive. An empty range on one side
 * means lines were only inserted or only removed, and its start is where they
 * would go.
 */
export declare class LineChange {
  /**
   * The change's zero-based position in its list of changes.
   */
  readonly index: number;
  /**
   * The first original line of the block.
   */
  readonly originalStart: number;
  /**
   * The original line after the block's last line.
   */
  readonly originalEnd: number;
  /**
   * The first modified line of the block.
   */
  readonly modifiedStart: number;
  /**
   * The modified line after the block's last line.
   */
  readonly modifiedEnd: number;
  /**
   * The block's lines that belong together, in order, apart from a pair at the
   * start of both sides; none when the block's lines simply face each other.
   */
  readonly anchors: IReadOnlyList<LineAnchor>;
  /**
   * Creates a line change. The values are stored as given, not checked.
   *
   * @param index The change's zero-based position in its list.
   * @param originalStart The first original line, zero-based.
   * @param originalEnd The original end line, exclusive.
   * @param modifiedStart The first modified line, zero-based.
   * @param modifiedEnd The modified end line, exclusive.
   * @param anchors The lines that belong together, in order on both sides and
   * inside the block; none by default.
   * @example
   * ```ts
   * import { LineChange } from "@noldova/code.editor.diff";
   *
   * const change = new LineChange(0, 2, 3, 2, 5);
   * change.originalLength; // 1
   * change.modifiedLength; // 3
   * ```
   */
  constructor(index: number, originalStart: number, originalEnd: number, modifiedStart: number, modifiedEnd: number, anchors?: IReadOnlyList<LineAnchor>);
  /**
   * The number of original lines in the block; zero for a pure insertion.
   */
  get originalLength(): number;
  /**
   * The number of modified lines in the block; zero for a pure removal.
   */
  get modifiedLength(): number;
  /**
   * The block split before each of its {@link LineChange.anchors}, in order,
   * the whole block when it has none. A view that shows the sides beside each
   * other fills up the shorter side of each section, so the anchors line up.
   */
  get sections(): IReadOnlyList<DiffSpan>;
  /**
   * Gives the block's first line on one side.
   *
   * @param side The side to read.
   * @returns {@link LineChange.originalStart} for {@link DiffSide.Original},
   * otherwise {@link LineChange.modifiedStart}.
   * @example
   * ```ts
   * import { DiffSide, LineChange } from "@noldova/code.editor.diff";
   *
   * new LineChange(0, 2, 3, 4, 6).startOf(DiffSide.Modified); // 4
   * ```
   */
  startOf(side: DiffSide): number;
  /**
   * Gives the block's exclusive end line on one side.
   *
   * @param side The side to read.
   * @returns {@link LineChange.originalEnd} for {@link DiffSide.Original},
   * otherwise {@link LineChange.modifiedEnd}.
   * @example
   * ```ts
   * import { DiffSide, LineChange } from "@noldova/code.editor.diff";
   *
   * new LineChange(0, 2, 3, 4, 6).endOf(DiffSide.Original); // 3
   * ```
   */
  endOf(side: DiffSide): number;
}

/**
 * A run of unchanged lines of a comparison, which a diff view may fold.
 * {@link DocumentDiff.unchangedRegions} produces them. Immutable.
 *
 * @remarks
 * Unless {@link DocumentDiff.showsWhitespaceChanges} is true, the two sides'
 * lines can differ in whitespace at their start and end. A host that edits,
 * copies or stages text takes each side's own lines, never one side's for the
 * other's.
 *
 * @example
 * ```ts
 * import { UnchangedRegion } from "@noldova/code.editor.diff";
 *
 * const region = new UnchangedRegion(10, 12, 40);
 * ```
 */
export declare class UnchangedRegion {
  /**
   * The region's first zero-based line in the original text.
   */
  readonly originalStart: number;

  /**
   * The region's first zero-based line in the modified text.
   */
  readonly modifiedStart: number;

  /**
   * The number of lines in the region, the same on both sides.
   */
  readonly length: number;

  /**
   * Creates a region. Nothing is checked.
   *
   * @param originalStart The first zero-based line in the original text.
   * @param modifiedStart The first zero-based line in the modified text.
   * @param length The number of lines in the region.
   * @example
   * ```ts
   * import { UnchangedRegion } from "@noldova/code.editor.diff";
   *
   * const region = new UnchangedRegion(0, 0, 25);
   * ```
   */
  constructor(originalStart: number, modifiedStart: number, length: number);
}

/**
 * Packs line changes into a flat `Int32Array` and back, so they can cross a
 * worker boundary as a transferable buffer.
 *
 * @example
 * ```ts
 * import { LineChange, LineChangeCodec } from "@noldova/code.editor.diff";
 * import { List } from "@noldova/context.collections";
 *
 * const values = LineChangeCodec.encode(new List([new LineChange(0, 1, 2, 1, 3)]));
 * LineChangeCodec.decode(values).get(0).modifiedEnd; // 3
 * ```
 */
export declare class LineChangeCodec {
  /**
   * The values packed for each change: 4.
   */
  static readonly width: number;

  /**
   * Packs line changes, or any diff ranges.
   *
   * @param changes The changes, in order.
   * @returns Four values per change, in order: original start, original end,
   * modified start, modified end. Each change's index is not kept.
   * @example
   * ```ts
   * import { LineChange, LineChangeCodec } from "@noldova/code.editor.diff";
   * import { List } from "@noldova/context.collections";
   *
   * LineChangeCodec.encode(new List([new LineChange(0, 1, 2, 1, 3)])); // Int32Array [1, 2, 1, 3]
   * ```
   */
  static encode(changes: IReadOnlyList<DiffSpan>): Int32Array;

  /**
   * Packs some of the changes into values made for all of them, so that a
   * long list can be packed a slice at a time.
   *
   * @param values Four values per change of the whole list.
   * @param changes The whole list.
   * @param start The first change to pack.
   * @param end The change after the last to pack.
   * @example
   * ```ts
   * import { LineChange, LineChangeCodec } from "@noldova/code.editor.diff";
   * import { List } from "@noldova/context.collections";
   *
   * const changes = new List([new LineChange(0, 1, 2, 1, 3), new LineChange(1, 5, 6, 6, 6)]);
   * const values = new Int32Array(changes.count() * LineChangeCodec.width);
   * LineChangeCodec.encodeInto(values, changes, 1, 2); // Int32Array [0, 0, 0, 0, 5, 6, 6, 6]
   * ```
   */
  static encodeInto(values: Int32Array, changes: IReadOnlyList<DiffSpan>, start: number, end: number): void;

  /**
   * Unpacks line changes that {@link LineChangeCodec.encode} packed.
   *
   * @param values Four values per change; trailing values short of a full
   * change are ignored.
   * @returns The changes in their packed order, each indexed by its place in
   * the result. Ranges that touch on both sides are the sections of one
   * change, and each section after its first starts with an anchor.
   * @example
   * ```ts
   * import { LineChangeCodec } from "@noldova/code.editor.diff";
   *
   * LineChangeCodec.decode(new Int32Array([1, 2, 1, 3])).get(0).originalStart; // 1
   * ```
   */
  static decode(values: Int32Array): IReadOnlyList<LineChange>;
}

/**
 * The worker side of the diff: serves the default algorithm's line diff, a
 * {@link LineDiffJob} of {@link DefaultDiffAlgorithm}, to the page's worker
 * runner. It imports no Angular, so it runs in a web worker.
 *
 * @remarks
 * An app's build bundles a worker only from the app's own source, so the app
 * keeps a worker file whose only work is this call, and starts it with
 * `new Worker(new URL(...), { type: "module" })` in its own source, as
 * `@noldova/code.editor.diff.angular`'s `DiffWorker.provide` shows.
 *
 * @example
 * ```ts
 * // src/app/diff.worker.ts
 * import { DiffWorkerHost } from "@noldova/code.editor.diff";
 *
 * DiffWorkerHost.serve(self);
 * ```
 */
export declare class DiffWorkerHost {
  /**
   * Answers the line diff jobs the scope receives, from now on.
   *
   * @param scope The worker's global scope, `self`.
   */
  static serve(scope: IMessageScope): void;
}

/**
 * Reports a {@link DocumentDiff} whose missing side has text: a side named
 * missing must be the empty text.
 */
export declare class MissingSideNotEmptyException extends Exception {
  /**
   * `MissingSideNotEmptyException`.
   */
  readonly name: string;

  /**
   * The side named missing.
   */
  readonly side: DiffSide;

  /**
   * Creates the exception with the message "The missing `side` side of a
   * diff must be the empty text."
   *
   * @param side The side named missing.
   * @example
   * ```ts
   * import { DiffSide, MissingSideNotEmptyException } from "@noldova/code.editor.diff";
   *
   * new MissingSideNotEmptyException(DiffSide.Original).message; // "The missing Original side of a diff must be the empty text."
   * ```
   */
  constructor(side: DiffSide);
}

/**
 * Compares two documents line by line and keeps the result current as either
 * of them is edited.
 *
 * @remarks
 * Every comparison runs through an {@link IBackgroundRunner}: in the browser
 * the diff editor passes a worker runner, and the default is a
 * {@link SlicedRunner} on the calling thread. While a run is out,
 * {@link DocumentDiff.pending} is true and the last changes move through each
 * edit, so the marks stay on the lines they belong to while a person types.
 * One run is out at a time; a result for text edited meanwhile is dropped and
 * the documents are compared again. The diffs of lines and of words come from
 * an {@link IDiffAlgorithm}, `@noldova/diff` by default. On the calling
 * thread the runner yields between slices around the algorithm's `lines`
 * call, not inside it. Dispose the diff to stop following the documents.
 *
 * @example
 * ```ts
 * import { TextDocument } from "@noldova/code.editor";
 * import { DocumentDiff } from "@noldova/code.editor.diff";
 *
 * using diff = new DocumentDiff(TextDocument.fromText("a\nb"), TextDocument.fromText("a\nc"));
 * await diff.settledAsync();
 * diff.changes.count(); // 1
 * ```
 */
export declare class DocumentDiff implements Disposable {
  /**
   * The document on the original side; the diff only reads it.
   */
  readonly original: TextDocument;

  /**
   * The document on the modified side; the diff only reads it.
   */
  readonly modified: TextDocument;

  /**
   * The algorithm that finds the changed lines and words.
   */
  readonly algorithm: IDiffAlgorithm;

  /**
   * The side that doesn't exist, as for a file added or deleted, or null
   * for a diff of two texts. With a side named, the diff runs no algorithm:
   * it has one change holding every line of the other side, but a last
   * empty line, and no line of the missing side, or none when the other side
   * is empty too, and it follows edits the same way.
   */
  readonly missingSide: DiffSide | null;

  /**
   * Starts comparing two documents and following their edits.
   *
   * @param original The document on the original side.
   * @param modified The document on the modified side.
   * @param algorithm The diff algorithm. Defaults to a
   * {@link DefaultDiffAlgorithm}, which uses `@noldova/diff`.
   * @param runner Where the line diff runs. Defaults to a
   * {@link SlicedRunner} on the calling thread; a worker runner keeps the
   * screen free while large documents are compared.
   * @param missingSide The side that doesn't exist, as for a file added or
   * deleted, whose document is then the empty text, or null, the default,
   * for a diff of two texts.
   * @throws {@link MissingSideNotEmptyException} when the document of the
   * side named missing isn't the empty text.
   * @example
   * ```ts
   * import { TextDocument } from "@noldova/code.editor";
   * import { DocumentDiff } from "@noldova/code.editor.diff";
   *
   * using diff = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText("b"));
   * ```
   */
  constructor(original: TextDocument, modified: TextDocument, algorithm?: IDiffAlgorithm, runner?: IBackgroundRunner, missingSide?: DiffSide | null);

  /**
   * The current changed line ranges, in document order. It is empty until the
   * first run lands or {@link DocumentDiff.startFrom} gives known ones. A new array replaces it after each edit, moved through
   * the edit, and again when the next run lands.
   *
   * @remarks
   * Unless {@link DocumentDiff.showsWhitespaceChanges} is true, the lines
   * between the changes can differ in whitespace at their start and end, so
   * they aren't equal text. A host that applies a change to a text or to a Git
   * diff, which lists those lines as changed, takes each side's own lines.
   */
  get changes(): IReadOnlyList<LineChange>;

  /**
   * True while a run is out, so that {@link DocumentDiff.changes} may be the
   * last result moved through the edits since.
   */
  get pending(): boolean;

  /**
   * True when the last run failed, such as when its algorithm threw. The
   * changes then stay as they were moved through the edits, and the next edit
   * runs the diff again.
   */
  get failed(): boolean;

  /**
   * The most characters, both sides of a change together, that
   * {@link DocumentDiff.rangesOf} compares; a longer change gets no
   * changed-word ranges. Defaults to 20,000. Setting another value drops
   * the cached ranges and tells the listeners.
   */
  get characterDiffLimit(): number;
  set characterDiffLimit(value: number);

  /**
   * Whether whitespace at the start or the end of a line counts as a change.
   * False by default: lines that differ only there are unchanged, so a block
   * moved one level deeper shows only the lines whose text changed. Setting
   * another value compares again, keeping the changes until the run lands,
   * and tells the listeners. A diff with a {@link DocumentDiff.missingSide}
   * shows every line either way.
   */
  get showsWhitespaceChanges(): boolean;
  set showsWhitespaceChanges(value: boolean);

  /**
   * True when the last run found no change only because
   * {@link DocumentDiff.showsWhitespaceChanges} is false: the two texts
   * differ, but only in whitespace at the start or the end of lines. It is
   * false until the first run lands, and keeps its value while a later one is
   * out, as the changes do.
   */
  get hidesOnlyWhitespaceChanges(): boolean;

  /**
   * Waits until no run is out.
   *
   * @returns A promise that settles once {@link DocumentDiff.pending} is
   * false or the diff is disposed; at once when no run is out.
   * @example
   * ```ts
   * import { TextDocument } from "@noldova/code.editor";
   * import { DocumentDiff } from "@noldova/code.editor.diff";
   *
   * using diff = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText("b"));
   * await diff.settledAsync();
   * diff.pending; // false
   * ```
   */
  settledAsync(): Promise<void>;

  /**
   * Shows known changes until the first run lands, such as those an earlier diff of the same two texts found, so a view of them doesn't change when it does.
   * It changes nothing once a run has landed.
   * Only the numbers of lines are checked, so a known change can name lines that differ in these texts: apply one, such as to stage or revert it, only once {@link DocumentDiff.pending} is false.
   *
   * @param changes The changes, in order, as {@link DocumentDiff.changes} listed them.
   * @returns False, with nothing changed, when they can't be the changes of texts with these numbers of lines; otherwise true.
   * @example
   * ```ts
   * import { TextDocument } from "@noldova/code.editor";
   * import { DocumentDiff } from "@noldova/code.editor.diff";
   *
   * using first = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText("b"));
   * await first.settledAsync();
   * using second = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText("b"));
   * second.startFrom(first.changes); // true
   * second.changes.count(); // 1, while second.pending is still true
   * ```
   */
  startFrom(changes: IReadOnlyList<LineChange>): boolean;

  /**
   * Finds the changed words and signs inside one changed line range.
   *
   * @remarks
   * A range holds whole words, runs of letters, digits, `_` and `$`, or single
   * signs, on one line, and starts and ends on one, never on whitespace. A run
   * in a script that writes no spaces between words, such as Japanese, Chinese
   * or Thai, counts as the words in it, and an emoji of several characters as
   * one sign. Two changed ones with nothing, one space or one sign between them
   * share a range. A line with more than half of its words and signs changed
   * gets none.
   *
   * @param change A change from {@link DocumentDiff.changes}.
   * @returns The changed ranges on each side, cached until the
   * diff next changes. Both lists are empty when either side of the
   * change has no lines, the two sides together exceed {@link DocumentDiff.characterDiffLimit},
   * only whitespace changed, or every changed line has more than half of its words and signs changed.
   * @example
   * ```ts
   * import { TextDocument } from "@noldova/code.editor";
   * import { DocumentDiff } from "@noldova/code.editor.diff";
   *
   * using diff = new DocumentDiff(TextDocument.fromText("a cat"), TextDocument.fromText("a car"));
   * diff.rangesOf(diff.changes.get(0)).modified; // the range 0:2 to 0:5
   * ```
   */
  rangesOf(change: LineChange): ChangeRanges;

  /**
   * Finds the change that covers a line on one side.
   *
   * @param line The zero-based line on that side.
   * @param side The side the line is on.
   * @returns The change whose lines on that side include the line, or `null`
   * when the line is unchanged. A change with no lines on that side covers
   * nothing there.
   * @example
   * ```ts
   * import { TextDocument } from "@noldova/code.editor";
   * import { DiffSide, DocumentDiff } from "@noldova/code.editor.diff";
   *
   * using diff = new DocumentDiff(TextDocument.fromText("a\nb"), TextDocument.fromText("a\nc"));
   * diff.changeAt(1, DiffSide.Original); // the change
   * diff.changeAt(0, DiffSide.Original); // null
   * ```
   */
  changeAt(line: number, side: DiffSide): LineChange | null;

  /**
   * Finds the next change, for a Next Change command.
   *
   * @param line The zero-based line on that side to search after.
   * @param side The side the line is on.
   * @returns The first change that starts after the line, or the first
   * change when none does, wrapping around; `null` when there are no changes.
   * @example
   * ```ts
   * import { TextDocument } from "@noldova/code.editor";
   * import { DiffSide, DocumentDiff } from "@noldova/code.editor.diff";
   *
   * using diff = new DocumentDiff(TextDocument.fromText("a\nb"), TextDocument.fromText("x\nb"));
   * diff.changeAfter(0, DiffSide.Modified); // the change at line 0, wrapped around
   * ```
   */
  changeAfter(line: number, side: DiffSide): LineChange | null;

  /**
   * Finds the previous change, for a Previous Change command.
   *
   * @param line The zero-based line on that side to search before.
   * @param side The side the line is on.
   * @returns The last change that starts before the line, or the last change
   * when none does, wrapping around; `null` when there are no changes.
   * @example
   * ```ts
   * import { TextDocument } from "@noldova/code.editor";
   * import { DiffSide, DocumentDiff } from "@noldova/code.editor.diff";
   *
   * using diff = new DocumentDiff(TextDocument.fromText("a\nb"), TextDocument.fromText("a\nc"));
   * diff.changeBefore(5, DiffSide.Modified); // the change at line 1
   * ```
   */
  changeBefore(line: number, side: DiffSide): LineChange | null;

  /**
   * Finds the runs of unchanged lines that a view can fold away. Their two
   * sides can differ in whitespace at the start and end of lines, unless
   * {@link DocumentDiff.showsWhitespaceChanges} is true.
   *
   * @param context The unchanged lines to keep visible next to each change.
   * No lines are kept before the first change's region at the document's
   * start or after the last change's region at its end.
   * @param minimum The fewest lines a region must hide to be listed.
   * @returns The foldable regions in document order, each with its start on
   * both sides and its length in lines; empty when there are no changes.
   * @example
   * ```ts
   * import { TextDocument } from "@noldova/code.editor";
   * import { DocumentDiff } from "@noldova/code.editor.diff";
   *
   * const same = Array.from({ length: 10 }, (_, i) => `line ${i}`).join("\n");
   * using diff = new DocumentDiff(TextDocument.fromText(same + "\nold"), TextDocument.fromText(same + "\nnew"));
   * diff.unchangedRegions(3, 1); // one region hiding 7 lines from line 0
   * ```
   */
  unchangedRegions(context: number, minimum: number): IReadOnlyList<UnchangedRegion>;

  /**
   * Subscribes to updates of the diff.
   *
   * @param listener Called after the changes are recomputed: after each edit
   * to either document, and when a run lands or fails, and when the character limit changes.
   * @returns A function that unsubscribes the listener.
   * @example
   * ```ts
   * import { TextDocument } from "@noldova/code.editor";
   * import { DocumentDiff } from "@noldova/code.editor.diff";
   *
   * using diff = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText("b"));
   * const stop = diff.onChange(() => console.log(diff.changes.count()));
   * stop();
   * ```
   */
  onChange(listener: () => void): () => void;

  /**
   * Stops following both documents' edits; a run still out is canceled and
   * its result ignored.
   *
   * @example
   * ```ts
   * import { TextDocument } from "@noldova/code.editor";
   * import { DocumentDiff } from "@noldova/code.editor.diff";
   *
   * const diff = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText("b"));
   * diff[Symbol.dispose]();
   * ```
   */
  [Symbol.dispose](): void;
}

/**
 * The default diff algorithm, `@noldova/diff`'s `TextDiff`.
 *
 * @example
 * ```ts
 * import { DefaultDiffAlgorithm } from "@noldova/code.editor.diff";
 * import { List } from "@noldova/context.collections";
 *
 * new DefaultDiffAlgorithm().lines(new List(["a", "b"]), new List(["a", "c"])).count(); // 1
 * ```
 */
export declare class DefaultDiffAlgorithm implements IDiffAlgorithm {
  /**
   * `noldova.diff`.
   */
  readonly id: string;

  /**
   * Finds the changed line ranges with `TextDiff.lines`.
   *
   * @param original The lines before.
   * @param modified The lines after.
   * @returns The changes in order and apart; none for equal sequences.
   * @example
   * ```ts
   * import { DefaultDiffAlgorithm } from "@noldova/code.editor.diff";
   * import { List } from "@noldova/context.collections";
   *
   * new DefaultDiffAlgorithm().lines(new List(["a"]), new List(["a"])).count(); // 0
   * ```
   */
  lines(original: IReadOnlyList<string>, modified: IReadOnlyList<string>): IReadOnlyList<DiffSpan>;
}

/**
 * The two line sequences a {@link LineDiffJob} compares. It holds only
 * arrays of strings, so it crosses to a worker as it is.
 *
 * @example
 * ```ts
 * import { LineDiffInput } from "@noldova/code.editor.diff";
 *
 * new LineDiffInput(["a"], ["b"]).modified; // ["b"]
 * ```
 */
export declare class LineDiffInput {
  /**
   * The lines before.
   */
  readonly original: readonly string[];

  /**
   * The lines after.
   */
  readonly modified: readonly string[];

  /**
   * Holds the two sequences.
   *
   * @param original The lines before.
   * @param modified The lines after.
   * @example
   * ```ts
   * import { LineDiffInput } from "@noldova/code.editor.diff";
   *
   * new LineDiffInput(["a"], ["b"]);
   * ```
   */
  constructor(original: readonly string[], modified: readonly string[]);
}

/**
 * The diff model's contribution: the default algorithm and its
 * {@link LineDiffJob}, in the registries' `diffAlgorithms` and
 * `backgroundJobs`.
 *
 * @example
 * ```ts
 * import { EditorRegistries } from "@noldova/code.editor";
 * import { DiffContribution } from "@noldova/code.editor.diff";
 *
 * const registries = new EditorRegistries();
 * registries.add(new DiffContribution());
 * registries.diffAlgorithms.current().id; // "noldova.diff"
 * ```
 */
export declare class DiffContribution implements IEditorContribution {
  /**
   * `"noldova.code.editor.diff"`.
   */
  readonly id: string;

  /**
   * Registers the default algorithm and its line diff job.
   *
   * @param registries The set to register them in.
   * @example
   * ```ts
   * import { EditorRegistries } from "@noldova/code.editor";
   * import { DiffContribution } from "@noldova/code.editor.diff";
   *
   * new DiffContribution().contribute(new EditorRegistries());
   * ```
   */
  contribute(registries: EditorRegistries): void;
}

/**
 * The background job that runs an algorithm's line diff and packs the result
 * with {@link LineChangeCodec}, so it crosses back from a worker without a
 * copy.
 *
 * @remarks
 * It then finds the {@link LineChange.anchors} of each change of up to 40,000
 * pairs of lines and 20 million words to compare: lines that share more than
 * half of their words. A larger change is left whole, without anchors. Two
 * lines whose word counts alone rule out a match are never compared, nor
 * counted. Its steps yield before the diff, for each line of a change it
 * matches, after about 65,000 characters read or words compared there, and
 * between slices of the packing; the algorithm's `lines` call itself is one
 * step, and so is comparing one pair of lines. A worker script serves it by its
 * name; the diff editor package's worker serves the default algorithm's.
 *
 * @example
 * ```ts
 * import { SlicedRunner } from "@noldova/code.editor";
 * import { DefaultDiffAlgorithm, LineChangeCodec, LineDiffInput, LineDiffJob } from "@noldova/code.editor.diff";
 *
 * const values = await new SlicedRunner().runAsync(new LineDiffJob(new DefaultDiffAlgorithm()), new LineDiffInput(["a"], ["b"]));
 * LineChangeCodec.decode(values).count(); // 1
 * ```
 */
export declare class LineDiffJob implements IBackgroundJob<LineDiffInput, Int32Array> {
  /**
   * `code.editor.diff.lines:` and the algorithm's id.
   */
  readonly name: string;

  /**
   * Makes the job for an algorithm.
   *
   * @param algorithm The algorithm whose `lines` the job runs.
   * @example
   * ```ts
   * import { DefaultDiffAlgorithm, LineDiffJob } from "@noldova/code.editor.diff";
   *
   * new LineDiffJob(new DefaultDiffAlgorithm()).name; // "code.editor.diff.lines:noldova.diff"
   * ```
   */
  constructor(algorithm: IDiffAlgorithm);

  /**
   * The job's steps, for a runner to drive.
   *
   * @param input The sequences to compare.
   * @returns A generator that yields between slices and returns the packed
   * changes.
   * @example
   * ```ts
   * import { DefaultDiffAlgorithm, LineDiffInput, LineDiffJob } from "@noldova/code.editor.diff";
   *
   * const steps = new LineDiffJob(new DefaultDiffAlgorithm()).steps(new LineDiffInput(["a"], ["a"]));
   * ```
   */
  steps(input: LineDiffInput): Generator<void, Int32Array, void>;
}
