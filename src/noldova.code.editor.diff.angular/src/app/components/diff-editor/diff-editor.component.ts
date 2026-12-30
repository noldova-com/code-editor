/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { afterNextRender, afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, input, type InputSignal, output, type OutputEmitterRef, signal, type Signal, untracked,
  viewChild, type WritableSignal } from "@angular/core";
import { CommandContext, ConditionValues, EditorFeatureSet, EditorRegistries, type ILanguageDefinition, type ILineTokenizer, KeyDispatchResult, KeyPress, type Setting, type TextDocument, TextPosition,
  TextSelection, TokenCache, UndoHistory } from "@noldova/code.editor";
import { BackgroundTicker, type CodeBarActionEvent, CodeEditorComponent, CodeEmbeddedLines, type CodeFold, type CodeGutterActionEvent, CodeTextStrength, type CodeInsertedRows,
  type CodePlace, ColoringScope, type ICodeDecorations, KeyScope,
  LanguageTokenizer } from "@noldova/code.editor.angular";
import { DiffSide, type DocumentDiff, type LineChange } from "@noldova/code.editor.diff";
import { type Enumerable, HashSet, type IReadOnlyList, type IReadOnlySet, List } from "@noldova/context.collections";

import { Resources } from "../../../resources.ts";
import { DiffLayout } from "../../enums/diff-layout.ts";
import type { IDiffActions } from "../../interfaces/i-diff-actions.ts";
import type { IDiffBars } from "../../interfaces/i-diff-bars.ts";
import type { IDiffNavigator } from "../../interfaces/i-diff-navigator.ts";
import { ChangeVisit } from "../../models/change-visit.ts";
import type { DiffActionEvent } from "../../models/diff-action-event.ts";
import type { DiffBarActionEvent } from "../../models/diff-bar-action-event.ts";
import { DiffBarRows } from "../../models/diff-bar-rows.ts";
import { DiffCaret } from "../../models/diff-caret.ts";
import { DiffFolds } from "../../models/diff-folds.ts";
import { DiffLayer } from "../../models/diff-layer.ts";
import { DiffMarks } from "../../models/diff-marks.ts";
import { DiffPlace } from "../../models/diff-place.ts";
import { InlineNumbering } from "../../models/inline-numbering.ts";
import { PairedRows } from "../../models/paired-rows.ts";
import { SideScroll } from "../../models/side-scroll.ts";
import { DiffEditorFeatures } from "../../services/diff-editor-features.ts";
import { DiffEditorRegistries } from "../../services/diff-editor-registries.ts";
import { DiffEditorSettings } from "../../services/diff-editor-settings.ts";

@Component({
  selector: "noldova-diff-editor",
  imports: [CodeEditorComponent],
  providers: [ColoringScope, KeyScope],
  templateUrl: "./diff-editor.component.html",
  styleUrl: "./diff-editor.component.css",
  host: {
    "class": Resources.hostClass,
    [Resources.inlineClassBinding]: "onePane()",
    [Resources.transparentClassBinding]: "transparent()"
  }
})
export class DiffEditorComponent implements IDiffNavigator {
  private readonly registries: EditorRegistries = new EditorRegistries(inject(DiffEditorRegistries).registries);
  private readonly conditions: ConditionValues = new ConditionValues(this.registries.conditions);
  private readonly features: EditorFeatureSet = new EditorFeatureSet();
  private readonly keys: KeyScope = inject(KeyScope);
  private readonly settingsVersion: WritableSignal<number> = signal<number>(0);
  private readonly originalView: Signal<CodeEditorComponent | undefined> = viewChild<CodeEditorComponent>("original");
  private readonly modifiedView: Signal<CodeEditorComponent> = viewChild.required<CodeEditorComponent>("modified");
  private readonly version: WritableSignal<number> = signal<number>(0);
  private readonly originalCache: WritableSignal<TokenCache | null> = signal<TokenCache | null>(null);
  private readonly opened: WritableSignal<IReadOnlySet<number>> = signal<IReadOnlySet<number>>(new HashSet<number>());
  private readonly width: WritableSignal<number> = signal<number>(Number.POSITIVE_INFINITY);
  private readonly caretAt: WritableSignal<DiffCaret | null> = signal<DiffCaret | null>(null);
  private originalTicker: BackgroundTicker | null = null;
  private visit: ChangeVisit | null = null;
  private readonly originalRows: WritableSignal<ReadonlyMap<number, number>> = signal<ReadonlyMap<number, number>>(new Map<number, number>());
  private readonly modifiedRows: WritableSignal<ReadonlyMap<number, number>> = signal<ReadonlyMap<number, number>>(new Map<number, number>());
  private readonly waitingScroll: WritableSignal<SideScroll | null> = signal<SideScroll | null>(null);
  private readonly edits: WritableSignal<number> = signal<number>(0);
  private leading: SideScroll | null = null;
  private levelEdits: number = 0;
  private readonly placing: WritableSignal<DiffPlace | null> = signal<DiffPlace | null>(null);
  private isCompared: boolean = false;

  public readonly diff: InputSignal<DocumentDiff> = input.required<DocumentDiff>();
  public readonly history: InputSignal<UndoHistory> = input.required<UndoHistory>();
  public readonly originalHistory: InputSignal<UndoHistory | null> = input<UndoHistory | null>(null);
  public readonly language: InputSignal<string | ILanguageDefinition | null> = input<string | ILanguageDefinition | null>(null);
  public readonly layout: InputSignal<DiffLayout> = input<DiffLayout>(DiffLayout.Automatic);
  public readonly originalLabel: InputSignal<string> = input.required<string>();
  public readonly modifiedLabel: InputSignal<string> = input.required<string>();
  public readonly readOnly: InputSignal<boolean> = input<boolean>(false);
  public readonly originalReadOnly: InputSignal<boolean> = input<boolean>(true);
  public readonly bars: InputSignal<IDiffBars | null> = input<IDiffBars | null>(null);
  public readonly barAction: OutputEmitterRef<DiffBarActionEvent> = output<DiffBarActionEvent>();
  public readonly actions: InputSignal<IDiffActions | null> = input<IDiffActions | null>(null);
  public readonly wrap: InputSignal<boolean> = input<boolean>(false);
  public readonly textStrength: InputSignal<CodeTextStrength> = input<CodeTextStrength>(CodeTextStrength.Thin);
  public readonly headers: InputSignal<boolean> = input<boolean>(false);
  public readonly transparent: InputSignal<boolean> = input<boolean>(false);
  public readonly startPlace: InputSignal<DiffPlace | null> = input<DiffPlace | null>(null);
  public readonly action: OutputEmitterRef<DiffActionEvent> = output<DiffActionEvent>();
  public readonly keySequencePending: OutputEmitterRef<string | null> = output<string | null>();

  protected readonly missingSide: Signal<DiffSide | null> = computed(() => this.diff().missingSide);
  private readonly tokenizer: Signal<ILineTokenizer | null> = LanguageTokenizer.of(this.language);
  public readonly inline: Signal<boolean> = computed(() => Object.isNull(this.missingSide()) && (this.layout() === DiffLayout.Inline ||
    this.layout() === DiffLayout.Automatic && this.width() < this.setting(DiffEditorSettings.inlineBreakpoint) * DiffEditorComponent.remPixels()));
  public readonly changeCount: Signal<number> = computed(() => {
    this.version();

    return this.diff().changes.count();
  });

  public readonly currentIndex: Signal<number | null> = computed(() => {
    this.version();
    const caret: DiffCaret | null = this.caretAt();

    return Object.isNull(caret) ? null : this.diff().changeAt(caret.line, caret.side)?.index ?? null;
  });

  // The headers count no lines while no line changed.
  protected readonly removedCount: Signal<string | null> = computed(() => {
    this.version();

    return this.diff().changes.any() ? `${Resources.removedPrefix}${this.diff().changes.sum(t => t.originalLength)}` : null;
  });

  protected readonly addedCount: Signal<string | null> = computed(() => {
    this.version();

    return this.diff().changes.any() ? `${Resources.addedPrefix}${this.diff().changes.sum(t => t.modifiedLength)}` : null;
  });

  protected readonly whitespaceOnly: Signal<boolean> = computed(() => {
    this.version();

    return this.diff().hidesOnlyWhitespaceChanges;
  });

  protected readonly resources: typeof Resources = Resources;
  protected readonly hasActions: Signal<boolean> = computed(() => !Object.isNull(this.actions()));
  protected readonly originalSide: DiffSide = DiffSide.Original;
  protected readonly modifiedSide: DiffSide = DiffSide.Modified;
  protected readonly onePane: Signal<boolean> = computed(() => this.inline() || !Object.isNull(this.missingSide()));
  protected readonly mainSide: Signal<DiffSide> = computed(() => this.missingSide() === DiffSide.Modified ? DiffSide.Original : DiffSide.Modified);

  protected readonly marks: Signal<DiffMarks> = computed(() => new DiffMarks(this.currentIndex(), this.actions(), this.inline(), this.mainSide()));

  protected readonly originalUndo: Signal<UndoHistory> = computed(() => this.originalHistory() ?? new UndoHistory(this.diff().original));
  protected readonly folds: Signal<DiffFolds> = computed(() => {
    this.version();
    const contextLines: number = this.setting(DiffEditorSettings.contextLines);

    return new DiffFolds(this.diff().unchangedRegions(contextLines, this.setting(DiffEditorSettings.minimumHiddenLines)), this.opened());
  });
  private readonly barRows: Signal<DiffBarRows> = computed(() => {
    this.version();

    return new DiffBarRows(this.diff(), this.bars());
  });
  protected readonly paired: Signal<PairedRows> = computed(() => {
    this.version();

    return new PairedRows(this.diff(), this.originalRows(), this.modifiedRows());
  });
  protected readonly originalDecorations: Signal<IReadOnlyList<ICodeDecorations>> = computed(() => {
    this.version();

    return new List<ICodeDecorations>([this.barRows().sideOf(DiffSide.Original), new DiffLayer(this.diff(), DiffSide.Original, null, null, this.marks(), this.paired())]);
  });
  protected readonly modifiedDecorations: Signal<IReadOnlyList<ICodeDecorations>> = computed(() => {
    this.version();

    return new List<ICodeDecorations>([this.barRows().sideOf(DiffSide.Modified), new DiffLayer(this.diff(), DiffSide.Modified, null, null, this.marks(), this.paired())]);
  });
  protected readonly inlineDecorations: Signal<IReadOnlyList<ICodeDecorations>> = computed(() => {
    this.version();
    const diff: DocumentDiff = this.diff();
    const marks: DiffMarks = this.marks();
    const removed: DiffLayer = new DiffLayer(diff, DiffSide.Original, new List<CodeInsertedRows>(), null, marks);
    const rows: IReadOnlyList<CodeInsertedRows> = diff.changes
      .where(t => t.originalLength > 0)
      .select((t): CodeInsertedRows => new CodeEmbeddedLines(t.modifiedStart, diff.original, t.originalStart, t.originalLength, this.originalCache(), removed))
      .toList();

    return new List<ICodeDecorations>([this.barRows().inline(), new DiffLayer(diff, DiffSide.Modified, rows, new InlineNumbering(diff), marks)]);
  });
  protected readonly announcement: WritableSignal<string> = signal<string>(Resources.empty);
  private readonly originalHighlightEnd: Signal<number> = computed(() => {
    this.version();
    const view: CodeEditorComponent = this.modifiedView();

    return DiffEditorComponent.originalLineAt(this.diff(), view.viewEnd()) + view.viewEndRows() + Resources.highlightAheadLines;
  });

  public constructor() {
    this.conditions.set(DiffEditorFeatures.inDiffEditor, true);
    this.features.provide(DiffEditorFeatures.navigator, this);
    this.keys.attach(t => this.contextAt(t));
    this.keys.listen(t => this.keySequencePending.emit(t));
    const settingsChange: Disposable = this.registries.settings.onChange(() => this.settingsVersion.update(t => t + 1));
    effect(onCleanup => onCleanup(this.diff().onChange(() => this.version.update(t => t + 1))));
    effect(onCleanup => onCleanup(this.diff().original.onChange(() => this.onEdit(this.modifiedView()))));
    effect(onCleanup => onCleanup(this.diff().modified.onChange(() => this.onEdit(this.originalView()))));
    effect(() => {
      const diff: DocumentDiff = this.diff();
      const start: DiffPlace | null = untracked(this.startPlace);
      this.isCompared = false;
      this.leading = null;
      if (Object.isNull(start))
        this.endPlacing();
      else
        this.placeAt(start.fits(diff) ? start : DiffPlace.start);
    });
    effect(() => {
      this.diff().characterDiffLimit = this.setting(DiffEditorSettings.characterDiffLimit);
    });
    effect(() => {
      this.diff().showsWhitespaceChanges = this.setting(DiffEditorSettings.showWhitespaceChanges);
    });
    effect(onCleanup => {
      const tokenizer: ILineTokenizer | null = this.inline() ? this.tokenizer() : null;
      const original: TextDocument = this.diff().original;
      const cache: TokenCache | null = Object.isNull(tokenizer) ? null : new TokenCache(original, tokenizer);
      const ticker: BackgroundTicker | null = Object.isNull(cache) ? null : new BackgroundTicker(original, hasTime => {
        const from: number = cache.validLineCount;
        const more: boolean = cache.advance(hasTime, untracked(this.originalHighlightEnd));
        this.onOriginalTokens(from, cache.validLineCount);

        return more;
      });
      this.originalCache.set(cache);
      this.originalTicker = ticker;
      onCleanup(() => {
        this.originalTicker = null;
        ticker?.[Symbol.dispose]();
        cache?.[Symbol.dispose]();
      });
    });
    afterRenderEffect(() => {
      this.originalHighlightEnd();
      untracked(() => this.originalTicker?.resume());
    });
    afterRenderEffect(() => {
      const isEdited: boolean = this.edits() !== this.levelEdits;
      this.levelEdits = this.edits();
      const original: CodeEditorComponent | undefined = this.originalView();
      if (Object.isUndefined(original)) {
        this.waitingScroll.set(null);

        return;
      }
      const modified: CodeEditorComponent = this.modifiedView();
      const originalRows: ReadonlyMap<number, number> = original.wrappedLines();
      const modifiedRows: ReadonlyMap<number, number> = modified.wrappedLines();
      if (!isEdited)
        untracked(() => {
          original.keepTop();
          modified.keepTop();
        });
      this.originalRows.set(originalRows);
      this.modifiedRows.set(modifiedRows);
    });
    afterRenderEffect({
      read: () => {
        const scroll: SideScroll | null = this.waitingScroll();
        if (Object.isNull(scroll) || !this.isLevel(scroll))
          return;
        this.waitingScroll.set(null);
        untracked(() => this.lead(scroll));
      }
    });
    afterRenderEffect(() => {
      this.version();
      const diff: DocumentDiff = this.diff();
      const place: DiffPlace | null = this.placing();
      if (this.isCompared || diff.pending)
        return;
      this.isCompared = true;
      if (!Object.isNull(place) && !place.fitsParts(untracked(this.folds).original.select(t => t.startLine)))
        this.placeAt(DiffPlace.start);
    });
    afterRenderEffect(() => {
      const place: DiffPlace | null = this.placing();
      const original: CodeEditorComponent | undefined = this.originalView();
      const modified: CodeEditorComponent = this.modifiedView();
      if (Object.isNull(place))
        return;
      untracked(() => {
        original?.showPlace(place.original);
        modified.showPlace(this.inline() ? place.inlineIn(this.diff()) : this.mainSide() === DiffSide.Original ? place.original : place.modified);
      });
    });
    afterRenderEffect({
      read: () => {
        this.version();
        const place: DiffPlace | null = this.placing();
        const original: CodeEditorComponent | undefined = this.originalView();
        if (Object.isNull(place) || Object.isUndefined(original) || Object.isNull(this.knownChanges()))
          return;
        const scroll: SideScroll = new SideScroll(original, this.modifiedView(), place.lead);
        if (this.isLevel(scroll) && !scroll.isLevel)
          untracked(() => this.lead(scroll));
      }
    });
    const host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const listener: (event: KeyboardEvent) => void = event => this.onKeyDown(event);
    const observer: ResizeObserver = new ResizeObserver(entries => {
      for (const entry of entries)
        this.width.set(entry.contentRect.width);
    });
    afterNextRender({
      earlyRead: () => {
        if (host.clientWidth > 0)
          this.width.set(DiffEditorComponent.contentWidth(host));
      }
    });
    observer.observe(host);
    host.addEventListener(Resources.keyDown, listener);
    inject(DestroyRef).onDestroy(() => {
      observer.disconnect();
      host.removeEventListener(Resources.keyDown, listener);
      settingsChange[Symbol.dispose]();
    });
  }

  public nextChange(): boolean {
    return this.moveToChange(true);
  }

  public previousChange(): boolean {
    return this.moveToChange(false);
  }

  public place(): DiffPlace | null {
    return untracked(() => {
      const changes: IReadOnlyList<LineChange> | null = this.knownChanges();
      const opened: IReadOnlySet<number> = this.isCompared ? new HashSet<number>(this.folds().original.where(t => !t.collapsed).select(t => t.startLine))
        : this.opened();
      const shown: CodePlace | null = this.modifiedView().place();
      if (this.mainSide() === DiffSide.Original)
        return DiffPlace.of(shown, null, opened, changes);

      return DiffPlace.of(this.inline() ? this.placeBeside(shown) : this.originalView()?.place() ?? null, shown, opened, changes);
    });
  }

  protected onScroll(original: CodeEditorComponent, modified: CodeEditorComponent, side: DiffSide): void {
    const scroll: SideScroll = new SideScroll(original, modified, side);
    if (this.leading?.isEchoedBy(scroll) ?? false)
      return;
    this.endPlacing();
    const isLevel: boolean = this.isLevel(scroll);
    this.waitingScroll.set(isLevel ? null : scroll);
    if (isLevel)
      this.lead(scroll);
    else
      scroll.keep();
  }

  protected endPlacing(): void {
    this.placing.set(null);
  }

  protected onBarAction(event: CodeBarActionEvent): void {
    this.barAction.emit(DiffBarRows.eventOf(event));
  }

  protected onGutterAction(event: CodeGutterActionEvent): void {
    const found: DiffActionEvent | null = this.marks().eventOf(event.marker, event.action);
    if (!Object.isNull(found))
      this.action.emit(found);
  }

  protected onSelections(side: DiffSide, folds: IReadOnlyList<CodeFold>, selections: IReadOnlyList<TextSelection>): void {
    this.endVisit(side, selections);
    this.caretAt.set(DiffEditorComponent.caretOf(side, selections));
    this.reveal(folds, selections);
  }

  // An edit made elsewhere moves the carets of the side it changed, but the current change stays with the side the person used last.
  protected onFollow(side: DiffSide, selections: IReadOnlyList<TextSelection>): void {
    this.endVisit(side, selections);
    if (this.caretAt()?.side === side)
      this.caretAt.set(DiffEditorComponent.caretOf(side, selections));
  }

  protected toggle(fold: CodeFold): void {
    const key: number = this.folds().keyOf(fold);
    this.opened.update(t => DiffEditorComponent.toggled(t, key, fold.collapsed));
  }

  protected reveal(folds: IReadOnlyList<CodeFold>, selections: IReadOnlyList<TextSelection>): void {
    const keys: Enumerable<number> = selections
      .select(t => this.folds().hiding(folds, t.head.line))
      .where((t): t is CodeFold => !Object.isNull(t))
      .select(t => this.folds().keyOf(t));
    if (keys.any())
      this.opened.update(t => new HashSet<number>(t.concat(keys)));
  }

  // The editor reports the caret a step placed once more as the key press that made the step ends, so only another caret ends the visit.
  private endVisit(side: DiffSide, selections: IReadOnlyList<TextSelection>): void {
    if (this.visit?.side === side && this.visit.caret !== selections.get(selections.count() - 1).head)
      this.visit = null;
  }

  private static caretOf(side: DiffSide, selections: IReadOnlyList<TextSelection>): DiffCaret {
    return new DiffCaret(side, selections.get(selections.count() - 1).head.line);
  }

  private lead(scroll: SideScroll): void {
    scroll.follow();
    this.leading = scroll;
  }

  private isLevel(scroll: SideScroll): boolean {
    const paired: PairedRows = this.paired();

    return scroll.original.wrappedLines() === this.originalRows() && scroll.modified.wrappedLines() === this.modifiedRows()
      && scroll.original.leastRows() === paired.original && scroll.modified.leastRows() === paired.modified;
  }

  private placeAt(place: DiffPlace): void {
    this.leading = null;
    this.opened.set(place.opened);
    this.placing.set(place);
  }

  private knownChanges(): IReadOnlyList<LineChange> | null {
    const diff: DocumentDiff = this.diff();

    return diff.pending && !diff.changes.any() ? null : diff.changes;
  }

  private placeBeside(shown: CodePlace | null): CodePlace | null {
    const diff: DocumentDiff = this.diff();

    return shown?.at(shown.embeddedLine ?? Math.min(DiffEditorComponent.originalLineAt(diff, shown.line), diff.original.lineCount - 1)) ?? null;
  }

  private onEdit(other: CodeEditorComponent | undefined): void {
    this.endPlacing();
    this.edits.update(t => t + 1);
    other?.releaseTop();
  }

  private onOriginalTokens(from: number, to: number): void {
    if (this.diff().changes.any(t => t.originalLength > 0 && t.originalStart < to && from < t.originalEnd))
      this.modifiedView().refreshTokens();
  }

  private setting<T>(setting: Setting<T>): T {
    this.settingsVersion();

    return this.registries.settings.get(setting);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing)
      return;
    const press: KeyPress = new KeyPress(event.key, event.code, event.shiftKey, event.ctrlKey, event.altKey, event.metaKey);
    if (this.keys.dispatch(press, this.contextAt(event.timeStamp)) === KeyDispatchResult.None)
      return;
    event.preventDefault();
    event.stopPropagation();
  }

  private contextAt(time: number): CommandContext {
    return new CommandContext(this.registries, this.conditions, this.features, null, time, 0);
  }

  private moveToChange(next: boolean): boolean {
    const original: CodeEditorComponent | undefined = this.originalView();
    const view: CodeEditorComponent = original?.hasFocus() === true ? original : this.modifiedView();
    const side: DiffSide = view === original ? DiffSide.Original : this.mainSide();
    const diff: DocumentDiff = this.diff();
    const change: LineChange | null = this.changeFrom(diff, view.caret(), side, next);
    if (Object.isNull(change)) {
      this.announcement.set(diff.hidesOnlyWhitespaceChanges ? Resources.whitespaceOnlyNote : Resources.noChanges);

      return false;
    }
    const lineCount: number = side === DiffSide.Original ? diff.original.lineCount : diff.modified.lineCount;
    const position: TextPosition = new TextPosition(Math.min(change.startOf(side), lineCount - 1), 0);
    view.select(new List<TextSelection>([new TextSelection(position, position)]));
    view.focus();
    this.visit = new ChangeVisit(side, change, view.caret());
    this.announcement.set(Resources.formatChange(change.index + 1, diff.changes.count(), change.originalLength, change.modifiedLength));

    return true;
  }

  // A change past a side's last line puts the caret on that line, before the change's own, so from there the next one is told by the change
  // moved to and not by the caret, until that side's selection changes.
  private changeFrom(diff: DocumentDiff, caret: TextPosition, side: DiffSide, next: boolean): LineChange | null {
    const visited: LineChange | null = this.visit?.side === side ? this.visit.change : null;
    if (Object.isNull(visited) || diff.changes.tryGet(visited.index) !== visited)
      return next ? diff.changeAfter(caret.line, side) : diff.changeBefore(caret.line, side);
    const count: number = diff.changes.count();

    return diff.changes.get((visited.index + (next ? 1 : count - 1)) % count);
  }

  private static toggled(opened: IReadOnlySet<number>, key: number, open: boolean): IReadOnlySet<number> {
    const next: HashSet<number> = new HashSet<number>(opened);
    if (open)
      next.add(key);
    else
      next.remove(key);

    return next;
  }

  private static originalLineAt(diff: DocumentDiff, line: number): number {
    const change: LineChange | undefined = diff.changes.lastOrDefault(t => t.modifiedStart < line);
    if (Object.isUndefined(change))
      return line;

    return line < change.modifiedEnd ? change.originalEnd : line - change.modifiedEnd + change.originalEnd;
  }

  private static contentWidth(host: HTMLElement): number {
    const style: CSSStyleDeclaration = getComputedStyle(host);

    return [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth].reduce((width, t) => width - Number.parseFloat(t), Number.parseFloat(style.width));
  }

  private static remPixels(): number {
    return Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  }
}
