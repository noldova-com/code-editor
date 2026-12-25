/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type IBackgroundRunner, type IDiffAlgorithm, SlicedRunner, type TextChange, type TextDocument, type TextRange } from "@noldova/code.editor";
import { Dictionary, Enumerable, HashSet, type IReadOnlyList, List } from "@noldova/context.collections";
import { CancellationTokenSource } from "@noldova/context.threading";

import { DiffSide } from "../enums/diff-side.js";
import { MissingSideNotEmptyException } from "../exceptions/missing-side-not-empty.exception.js";
import { ChangeRanges } from "../models/change-ranges.js";
import { LineChange } from "../models/line-change.js";
import { LineDiffInput } from "../models/line-diff-input.js";
import { UnchangedRegion } from "../models/unchanged-region.js";
import { Resources } from "../resources.js";
import { ChangeMapper } from "./change-mapper.js";
import { DefaultDiffAlgorithm } from "./default-diff-algorithm.js";
import { LineChangeCodec } from "./line-change-codec.js";
import { LineDiffJob } from "./line-diff-job.js";
import { TokenDiff } from "./token-diff.js";

export class DocumentDiff implements Disposable {
  public readonly original: TextDocument;
  public readonly modified: TextDocument;
  public readonly algorithm: IDiffAlgorithm;
  public readonly missingSide: DiffSide | null;
  private readonly runner: IBackgroundRunner;
  private readonly job: LineDiffJob;
  private readonly listeners: HashSet<() => void> = new HashSet<() => void>();
  private readonly ranges: Dictionary<LineChange, ChangeRanges> = new Dictionary<LineChange, ChangeRanges>();
  private readonly stops: List<() => void>;
  private changeList: IReadOnlyList<LineChange> = new List<LineChange>();
  private limit: number = Resources.defaultCharacterDiffLimit;
  private generation: number = 0;
  private running: CancellationTokenSource | null = null;
  private waiting: boolean = false;
  private lastFailed: boolean = false;
  private compared: boolean = false;
  private whitespaceShown: boolean = false;
  private whitespaceOnly: boolean = false;
  private disposed: boolean = false;

  public constructor(original: TextDocument, modified: TextDocument, algorithm: IDiffAlgorithm = new DefaultDiffAlgorithm(),
    runner: IBackgroundRunner = new SlicedRunner(), missingSide: DiffSide | null = null) {
    if (!Object.isNull(missingSide) && (missingSide === DiffSide.Original ? original : modified).length > 0)
      throw new MissingSideNotEmptyException(missingSide);
    this.original = original;
    this.modified = modified;
    this.algorithm = algorithm;
    this.missingSide = missingSide;
    this.runner = runner;
    this.job = new LineDiffJob(algorithm);
    this.stops = new List<() => void>([original.onChange(t => this.onEdit(t, DiffSide.Original)), modified.onChange(t => this.onEdit(t, DiffSide.Modified))]);
    this.request();
  }

  public get changes(): IReadOnlyList<LineChange> {
    return this.changeList;
  }

  public get pending(): boolean {
    return this.waiting;
  }

  public get failed(): boolean {
    return this.lastFailed;
  }

  public get characterDiffLimit(): number {
    return this.limit;
  }

  public set characterDiffLimit(value: number) {
    if (value === this.limit)
      return;
    this.limit = value;
    this.notify();
  }

  public get showsWhitespaceChanges(): boolean {
    return this.whitespaceShown;
  }

  public set showsWhitespaceChanges(value: boolean) {
    if (value === this.whitespaceShown || this.disposed)
      return;
    this.whitespaceShown = value;
    this.request();
    this.notify();
  }

  public get hidesOnlyWhitespaceChanges(): boolean {
    return this.whitespaceOnly;
  }

  public async settledAsync(): Promise<void> {
    while (this.waiting && !this.disposed) {
      const settled: PromiseWithResolvers<void> = Promise.withResolvers<void>();
      const stop: () => void = this.onChange(() => settled.resolve());
      await settled.promise;
      stop();
    }
  }

  public startFrom(changes: IReadOnlyList<LineChange>): boolean {
    if (!this.fits(changes))
      return false;
    if (!this.compared && !this.disposed) {
      this.changeList = changes;
      this.notify();
    }

    return true;
  }

  public rangesOf(change: LineChange): ChangeRanges {
    let ranges: ChangeRanges | undefined = this.ranges.tryGet(change);
    if (Object.isUndefined(ranges)) {
      ranges = this.tokenRanges(change);
      this.ranges.set(change, ranges);
    }

    return ranges;
  }

  public changeAt(line: number, side: DiffSide): LineChange | null {
    let low: number = 0;
    let high: number = this.changeList.count();
    while (low < high) {
      const middle: number = Math.floor((low + high) / 2);
      if (this.changeList.get(middle).startOf(side) <= line)
        low = middle + 1;
      else
        high = middle;
    }
    const change: LineChange | undefined = this.changeList.tryGet(low - 1);

    return !Object.isUndefined(change) && line < change.endOf(side) ? change : null;
  }

  public changeAfter(line: number, side: DiffSide): LineChange | null {
    return this.changeList.firstOrDefault(t => t.startOf(side) > line) ?? this.changeList.firstOrDefault() ?? null;
  }

  public changeBefore(line: number, side: DiffSide): LineChange | null {
    return this.changeList.lastOrDefault(t => t.startOf(side) < line) ?? this.changeList.lastOrDefault() ?? null;
  }

  public unchangedRegions(context: number, minimum: number): IReadOnlyList<UnchangedRegion> {
    const regions: List<UnchangedRegion> = new List<UnchangedRegion>();
    let original: number = 0;
    let modified: number = 0;
    let first: boolean = true;
    for (const change of this.changeList) {
      DocumentDiff.addRegion(regions, original, modified, change.originalStart - original, first ? 0 : context, context, minimum);
      first = false;
      original = change.originalEnd;
      modified = change.modifiedEnd;
    }
    if (!first)
      DocumentDiff.addRegion(regions, original, modified, this.original.lineCount - original, context, 0, minimum);

    return regions;
  }

  public onChange(listener: () => void): () => void {
    this.listeners.add(listener);

    return () => this.listeners.remove(listener);
  }

  public [Symbol.dispose](): void {
    this.disposed = true;
    for (const stop of this.stops)
      stop();
    try {
      this.running?.cancel();
    }
    finally {
      this.notify();
    }
  }

  private onEdit(change: TextChange, side: DiffSide): void {
    this.changeList = ChangeMapper.through(this.changeList, change, side);
    this.request();
    this.notify();
  }

  private request(): void {
    this.generation++;
    this.waiting = true;
    if (Object.isNull(this.running))
      this.start();
  }

  private start(): void {
    const generation: number = this.generation;
    if (!Object.isNull(this.missingSide)) {
      this.land(generation, this.wholeChange(this.missingSide));

      return;
    }
    const running: CancellationTokenSource = new CancellationTokenSource();
    this.running = running;
    const input: LineDiffInput = new LineDiffInput(this.comparedLines(this.original), this.comparedLines(this.modified));
    this.runner.runAsync(this.job, input, running.token)
      .then(t => this.land(generation, LineChangeCodec.decode(t)), () => this.land(generation, null));
  }

  private land(generation: number, changes: IReadOnlyList<LineChange> | null): void {
    this.running?.[Symbol.dispose]();
    this.running = null;
    if (this.disposed)
      return;
    if (generation !== this.generation) {
      this.start();

      return;
    }
    this.waiting = false;
    this.lastFailed = Object.isNull(changes);
    if (!Object.isNull(changes)) {
      this.compared = true;
      this.changeList = changes;
      this.whitespaceOnly = !this.whitespaceShown && !changes.any() && this.anyLineDiffers();
    }
    this.notify();
  }

  private fits(changes: IReadOnlyList<LineChange>): boolean {
    let original: number = 0;
    let modified: number = 0;
    for (const change of changes) {
      if (change.originalStart < original || change.originalStart - original !== change.modifiedStart - modified)
        return false;
      original = change.originalEnd;
      modified = change.modifiedEnd;
    }

    return !Object.isNull(this.missingSide) || original <= this.original.lineCount && this.original.lineCount - original === this.modified.lineCount - modified;
  }

  private comparedLines(document: TextDocument): readonly string[] {
    return Enumerable.range(0, document.lineCount).select(t => this.whitespaceShown ? document.lineText(t) : document.lineText(t).trim()).toArray();
  }

  private anyLineDiffers(): boolean {
    return Enumerable.range(0, this.original.lineCount).any(t => this.original.lineText(t) !== this.modified.lineText(t));
  }

  private wholeChange(missing: DiffSide): IReadOnlyList<LineChange> {
    const shown: TextDocument = missing === DiffSide.Original ? this.modified : this.original;
    const last: number = shown.lineCount - 1;
    const length: number = shown.lineText(last).length === 0 ? last : shown.lineCount;
    if (length === 0)
      return new List<LineChange>();

    return new List<LineChange>([missing === DiffSide.Original ? new LineChange(0, 0, 0, 0, length) : new LineChange(0, 0, length, 0, 0)]);
  }

  private notify(): void {
    this.ranges.clear();
    for (const listener of this.listeners)
      listener();
  }

  private tokenRanges(change: LineChange): ChangeRanges {
    const original: IReadOnlyList<string> = DocumentDiff.linesOf(this.original, change.originalStart, change.originalEnd);
    const modified: IReadOnlyList<string> = DocumentDiff.linesOf(this.modified, change.modifiedStart, change.modifiedEnd);
    if (!original.any() || !modified.any() || DocumentDiff.lengthOf(original) + DocumentDiff.lengthOf(modified) > this.limit)
      return new ChangeRanges(new List<TextRange>(), new List<TextRange>());

    return TokenDiff.rangesOf(this.algorithm, change, original, modified);
  }

  private static addRegion(regions: List<UnchangedRegion>, original: number, modified: number, length: number, before: number, after: number,
    minimum: number): void {
    const hidden: number = length - before - after;
    if (hidden >= minimum)
      regions.add(new UnchangedRegion(original + before, modified + before, hidden));
  }

  private static linesOf(document: TextDocument, start: number, end: number): IReadOnlyList<string> {
    return Enumerable.range(start, end - start).select(t => document.lineText(t)).toList();
  }

  private static lengthOf(lines: IReadOnlyList<string>): number {
    return lines.sum(t => t.length + Resources.lineFeed.length) - Resources.lineFeed.length;
  }
}
