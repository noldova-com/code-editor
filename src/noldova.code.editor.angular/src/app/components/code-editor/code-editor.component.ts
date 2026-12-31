/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { NgTemplateOutlet } from "@angular/common";
import { afterNextRender, afterRenderEffect, Component, computed, DestroyRef, DOCUMENT, effect, type ElementRef, inject, input, type InputSignal, output,
  type OutputEmitterRef, PendingTasks, signal, type Signal, untracked, viewChild, type WritableSignal } from "@angular/core";
import { CommandContext, ConditionValues, CoreCommands, CoreConditions, CoreSettings, EditorFeatures, EditorFeatureSet, EditorRegistries, EditorSession,
  type ILanguageDefinition, type ILineTokenizer, KeyDispatchResult, KeyPress, Required, type SearchQuery, SearchResults, type SearchScope, SelectionUnit, type TextDocument, TextPosition, TextRange,
  type TextSearch, TextSelection, TokenCache, type TokenTypeRegistry, type UndoHistory } from "@noldova/code.editor";
import { type IReadOnlyList, List } from "@noldova/context.collections";
import { IconButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { CodeRowKind } from "../../enums/code-row-kind.ts";
import { CodeTextStrength } from "../../enums/code-text-strength.ts";
import type { FoldShortcut } from "../../enums/fold-shortcut.ts";
import type { ICodeDecorations } from "../../interfaces/i-code-decorations.ts";
import { BarShape } from "../../models/shapes/bar-shape.ts";
import { ChangeShape } from "../../models/shapes/change-shape.ts";
import type { CodeBar } from "../../models/decorations/code-bar.ts";
import type { CodeBarAction } from "../../models/decorations/code-bar-action.ts";
import { CodeBarActionEvent } from "../../models/decorations/code-bar-action-event.ts";
import type { CodeGutterAction } from "../../models/decorations/code-gutter-action.ts";
import type { CodeGutterActions } from "../../models/decorations/code-gutter-actions.ts";
import { CodeGutterActionEvent } from "../../models/decorations/code-gutter-action-event.ts";
import type { CodeGutterMarker } from "../../models/decorations/code-gutter-marker.ts";
import { AwaitedReveal } from "../../models/folding/awaited-reveal.ts";
import type { CodeBlock } from "../../models/folding/code-block.ts";
import { CodeBlocks } from "../../models/folding/code-blocks.ts";
import type { CodeFold } from "../../models/folding/code-fold.ts";
import type { CodeTail } from "../../models/folding/code-tail.ts";
import { FoldTails } from "../../models/folding/fold-tails.ts";
import { FoldShortcuts } from "../../models/folding/fold-shortcuts.ts";
import { FoldedRows } from "../../models/folding/folded-rows.ts";
import { FoldedView } from "../../models/folding/folded-view.ts";
import { PlacedTail } from "../../models/folding/placed-tail.ts";
import { LanguageTokenizer } from "../../models/language-tokenizer.ts";
import { CodePlace } from "../../models/rows/code-place.ts";
import type { CodeRow } from "../../models/rows/code-row.ts";
import { CodeSearch } from "../../models/code-search.ts";
import { FindScope } from "../../models/find-scope.ts";
import { MatchRequest } from "../../models/match-request.ts";
import { PressedPlace } from "../../models/pressed-place.ts";
import { CodeShape } from "../../models/shapes/code-shape.ts";
import type { LayoutRow } from "../../models/rows/layout-row.ts";
import { LineBreaker } from "../../models/rows/line-breaker.ts";
import { LineWraps } from "../../models/rows/line-wraps.ts";
import type { MatchShape } from "../../models/shapes/match-shape.ts";
import { RowBuilder } from "../../models/rows/row-builder.ts";
import { RowLayout } from "../../models/rows/row-layout.ts";
import { RowPiece } from "../../models/rows/row-piece.ts";
import { ScrollScale } from "../../models/scroll-scale.ts";
import { TextMeasure } from "../../models/text-measure.ts";
import { TopRow } from "../../models/rows/top-row.ts";
import { CaretBlink } from "../../models/caret-blink.ts";
import { CodeEditorView } from "../../models/code-editor-view.ts";
import { ViewColors } from "../../models/view-colors.ts";
import { BackgroundTicker } from "../../services/background-ticker.ts";
import { CodeEditorFeatures } from "../../services/code-editor-features.ts";
import { ColoringScope } from "../../services/coloring-scope.ts";
import { KeyScope } from "../../services/key-scope.ts";
import { CodeEditorRegistries } from "../../services/code-editor-registries.ts";
import { TokenStyleSheet } from "../../services/token-style-sheet.ts";
import { FindBarComponent } from "../find-bar/find-bar.component.ts";

@Component({
  selector: "noldova-code-editor",
  imports: [FindBarComponent, IconButtonComponent, NgTemplateOutlet, TooltipDirective],
  providers: [KeyScope],
  templateUrl: "./code-editor.component.html",
  styleUrl: "./code-editor.component.css",
  host: {
    "class": Resources.codeEditorClass,
    [Resources.focusedClassBinding]: "focused()",
    [Resources.draggingClassBinding]: "dragsFromCode()",
    [Resources.textOnlyClassBinding]: "textOnly()",
    [Resources.transparentClassBinding]: "transparent()",
    [Resources.wrapClassBinding]: "wrap()",
    [Resources.strongClassBinding]: "strong()"
  }
})
export class CodeEditorComponent {
  private static readonly NO_DECORATIONS: IReadOnlyList<ICodeDecorations> = new List<ICodeDecorations>();
  private static readonly NO_FOLDS: IReadOnlyList<CodeFold> = new List<CodeFold>();
  private static readonly NO_SELECTIONS: IReadOnlyList<TextSelection> = new List<TextSelection>();
  private static readonly USED_TOKENIZERS: WeakSet<ILineTokenizer> = new WeakSet<ILineTokenizer>();
  private readonly scroller: Signal<ElementRef<HTMLDivElement>> = viewChild.required<ElementRef<HTMLDivElement>>("scroller");
  private readonly content: Signal<ElementRef<HTMLDivElement>> = viewChild.required<ElementRef<HTMLDivElement>>("content");
  private readonly textInput: Signal<ElementRef<HTMLTextAreaElement>> = viewChild.required<ElementRef<HTMLTextAreaElement>>("input");
  private readonly markProbe: Signal<ElementRef<HTMLSpanElement> | undefined> = viewChild<ElementRef<HTMLSpanElement>>("markProbe");
  private readonly probe: Signal<ElementRef<HTMLSpanElement>> = viewChild.required<ElementRef<HTMLSpanElement>>("probe");
  private readonly sizer: Signal<ElementRef<HTMLDivElement>> = viewChild.required<ElementRef<HTMLDivElement>>("sizer");
  private readonly lines: Signal<ElementRef<HTMLDivElement>> = viewChild.required<ElementRef<HTMLDivElement>>("lines");
  private readonly findBar: Signal<FindBarComponent | undefined> = viewChild(FindBarComponent);
  private readonly registries: EditorRegistries = new EditorRegistries(inject(CodeEditorRegistries).registries);
  private readonly conditions: ConditionValues = new ConditionValues(this.registries.conditions);
  protected readonly tokenTypes: TokenTypeRegistry = this.registries.tokenTypes;
  private readonly view: CodeEditorView = new CodeEditorView(t => this.openSearch(t), () => this.closeSearch(), t => this.toggleFold(t), t => this.scrollRows(t));
  private readonly query: WritableSignal<SearchQuery | null> = signal<SearchQuery | null>(null);
  private readonly colors: WritableSignal<ViewColors | null> = signal<ViewColors | null>(null);
  private readonly prepared: WritableSignal<ViewColors | null> = signal<ViewColors | null>(null);
  private readonly colored: WritableSignal<ViewColors | null> = signal<ViewColors | null>(null);
  private readonly coloring: ColoringScope | null = inject(ColoringScope, { optional: true });
  private readonly pendingTasks: PendingTasks = inject(PendingTasks);
  private endColoring: (() => void) | null = null;
  protected readonly held: WritableSignal<boolean> = signal<boolean>(false);
  protected readonly strong: Signal<boolean> = computed(() => this.textStrength() === CodeTextStrength.Strong &&
    this.conditions.get(CoreConditions.platform.name) === Resources.platformMac);
  private readonly window: Window = Required.value(inject(DOCUMENT).defaultView);
  private holdTimer: number | null = null;
  private isHoldSpent: boolean = false;
  private isSeen: boolean = false;
  private picture: HTMLDivElement | null = null;
  private pictureTop: number = 0;
  private pictureLeft: number = 0;
  private isTokenizerUsed: boolean = false;
  private highlightTicker: BackgroundTicker | null = null;
  private readonly searchProgress: WritableSignal<number> = signal<number>(0);
  private pendingMatch: MatchRequest | null = null;
  private readonly textVersion: WritableSignal<number> = signal<number>(0);
  private readonly measure: WritableSignal<TextMeasure | null> = signal<TextMeasure | null>(null);
  private readonly pointerY: WritableSignal<number | null> = signal<number | null>(null);
  private readonly scrollTop: WritableSignal<number> = signal<number>(0);
  private readonly viewportHeight: WritableSignal<number> = signal<number>(0);
  private readonly scrollLeft: WritableSignal<number> = signal<number>(0);
  private readonly viewportWidth: WritableSignal<number> = signal<number>(0);
  private readonly ownRange: WritableSignal<number> = signal<number>(0);
  private followed: number | null = null;
  // Where the last reveal left the view sideways, until a scroll event or another move comes.
  private revealedLeft: number | null = null;
  private stopDrag: (() => void) | null = null;
  private pressed: PressedPlace | null = null;
  private blockInset: number = 0;
  private readonly textWidth: WritableSignal<number> = signal<number>(0);
  private readonly markWidth: WritableSignal<number> = signal<number>(0);
  private readonly wraps: WritableSignal<LineWraps | null> = signal<LineWraps | null>(null);
  private wrappedDocument: TextDocument | null = null;
  private readonly wrapsVersion: WritableSignal<number> = signal<number>(0);
  private keptTop: TopRow | null = null;
  private keptRest: number = 0;
  private isMoved: boolean = false;
  private keptAt: number = 0;
  private readonly waitingPlace: WritableSignal<CodePlace | null> = signal<CodePlace | null>(null);
  private isPlaced: boolean = false;
  private foldedView: FoldedView | null = null;
  private awaited: AwaitedReveal | null = null;
  private readonly due: WritableSignal<TextPosition | null> = signal<TextPosition | null>(null);
  private toldAt: number | null = null;
  private readonly keys: KeyScope = inject(KeyScope);

  public readonly document: InputSignal<TextDocument> = input.required<TextDocument>();
  public readonly history: InputSignal<UndoHistory> = input.required<UndoHistory>();
  public readonly language: InputSignal<string | ILanguageDefinition | null> = input<string | ILanguageDefinition | null>(null);
  public readonly label: InputSignal<string> = input.required<string>();
  public readonly readOnly: InputSignal<boolean> = input<boolean>(false);
  public readonly tabIndents: InputSignal<boolean> = input<boolean>(false);
  public readonly decorations: InputSignal<IReadOnlyList<ICodeDecorations>> = input<IReadOnlyList<ICodeDecorations>>(CodeEditorComponent.NO_DECORATIONS);
  public readonly folds: InputSignal<IReadOnlyList<CodeFold>> = input<IReadOnlyList<CodeFold>>(CodeEditorComponent.NO_FOLDS);
  public readonly textOnly: InputSignal<boolean> = input<boolean>(false);
  public readonly transparent: InputSignal<boolean> = input<boolean>(false);
  public readonly actionStrip: InputSignal<boolean> = input<boolean>(false);
  public readonly sidewaysRange: InputSignal<number> = input<number>(0);
  public readonly wrap: InputSignal<boolean> = input<boolean>(false);
  public readonly textStrength: InputSignal<CodeTextStrength> = input<CodeTextStrength>(CodeTextStrength.Thin);
  public readonly leastRows: InputSignal<ReadonlyMap<number, number>> = input<ReadonlyMap<number, number>>(CodeBlocks.noRows);
  public readonly selectionsChange: OutputEmitterRef<IReadOnlyList<TextSelection>> = output<IReadOnlyList<TextSelection>>();
  public readonly selectionsFollow: OutputEmitterRef<IReadOnlyList<TextSelection>> = output<IReadOnlyList<TextSelection>>();
  public readonly scrollChange: OutputEmitterRef<number> = output<number>();
  public readonly sidewaysScroll: OutputEmitterRef<number> = output<number>();
  public readonly foldToggle: OutputEmitterRef<CodeFold> = output<CodeFold>();
  public readonly barAction: OutputEmitterRef<CodeBarActionEvent> = output<CodeBarActionEvent>();
  public readonly gutterAction: OutputEmitterRef<CodeGutterActionEvent> = output<CodeGutterActionEvent>();
  public readonly keySequencePending: OutputEmitterRef<string | null> = output<string | null>();

  private readonly tokenizer: Signal<ILineTokenizer | null> = LanguageTokenizer.of(this.language);

  protected readonly version: WritableSignal<number> = signal<number>(0);
  private readonly tokensVersion: WritableSignal<number> = signal<number>(0);
  protected readonly focused: WritableSignal<boolean> = signal<boolean>(false);
  protected readonly dragsFromCode: WritableSignal<boolean> = signal<boolean>(false);
  protected readonly blink: CaretBlink = new CaretBlink(this.window);
  protected readonly composing: WritableSignal<string | null> = signal<string | null>(null);
  protected readonly session: Signal<EditorSession> = computed(() => new EditorSession(this.document(), this.history()));
  protected readonly selections: Signal<IReadOnlyList<TextSelection>> = computed(() => {
    this.version();

    return this.session().selections;
  });
  protected readonly lineHeight: Signal<number> = computed(() => this.measure()?.lineHeight ?? 0);
  protected readonly plan: Signal<CodeBlocks> = computed(() => {
    this.textVersion();
    this.wrapsVersion();

    return new CodeBlocks(this.document().lineCount, this.decorations(), this.folds(), this.wraps(), this.leastRows(), this.tailsOf());
  });
  protected readonly layout: Signal<RowLayout> = computed(() => new RowLayout(this.document().lineCount, this.plan().blocks, this.wraps()?.rows));
  private readonly scale: Signal<ScrollScale> = computed(() => new ScrollScale(this.layout().rowCount * this.lineHeight(), this.viewportHeight()));
  private readonly ratio: Signal<number> = computed(() => this.scale().ratio);
  protected readonly height: Signal<number> = computed(() => this.scale().height);
  private readonly wide: WritableSignal<boolean> = signal<boolean>(false);
  protected readonly scrolls: Signal<boolean> = computed(() => this.wide() || this.height() > this.viewportHeight());
  private readonly drawsAll: Signal<boolean> = computed(() => this.textOnly() && this.layout().rowCount <= Resources.textOnlyDrawnLines);
  protected readonly regionTabIndex: Signal<number | null> = computed(() => {
    if (!this.textOnly())
      return null;

    return this.scrolls() ? Resources.tabStopIndex : Resources.focusableIndex;
  });
  protected readonly description: Signal<string | null> = computed(() => this.textOnly() && !this.drawsAll() && this.scrolls()
    ? Resources.formatTextDescription(this.layout().rowCount) : null);
  private readonly top: WritableSignal<number> = signal<number>(0);
  private readonly shift: Signal<number> = computed(() => this.top() - this.scrollTop());
  protected readonly digits: Signal<number> = computed(() => String(this.plan().largestNumber).length);
  protected readonly firstRow: Signal<number> = computed(() => {
    const lineHeight: number = this.lineHeight();

    if (lineHeight === 0 || this.drawsAll())
      return 0;

    return Math.max(0, Math.floor(this.top() / lineHeight) - Resources.marginLines);
  });
  protected readonly lastRow: Signal<number> = computed(() => {
    const lineHeight: number = this.lineHeight();

    if (lineHeight === 0)
      return 0;
    if (this.drawsAll())
      return this.layout().rowCount;

    return Math.min(this.layout().rowCount, Math.ceil((this.top() + this.viewportHeight()) / lineHeight) + Resources.marginLines);
  });
  private readonly hasRows: Signal<boolean> = computed(() => this.lastRow() > 0);
  // Compares with the inputs, since the views beside this one read it before this view's effects make the colors of a new document.
  private readonly isColoring: Signal<boolean> = computed(() => {
    const tokenizer: ILineTokenizer | null = this.tokenizer();
    const prepared: ViewColors | null = this.prepared();

    return !Object.isNull(tokenizer) && this.hasRows() && (prepared?.document !== this.document() || prepared.tokenizer !== tokenizer);
  });
  private readonly endRow: Signal<LayoutRow | null> = computed(() => {
    const lastRow: number = this.lastRow();

    return lastRow === 0 ? null : this.layout().rowAt(lastRow - 1);
  });
  public readonly viewEndRows: Signal<number> = computed(() => {
    const row: LayoutRow | null = this.endRow();

    return Object.isNull(row) || Object.isNull(row.block) || Object.isNull(row.block.rows) ? 0 : row.index + 1;
  });
  public readonly viewEnd: Signal<number> = computed(() => {
    const row: LayoutRow | null = this.endRow();

    return Object.isNull(row) ? 0 : row.line + (this.viewEndRows() === 0 ? 1 : 0);
  });
  public readonly ownSidewaysRange: Signal<number> = this.ownRange.asReadonly();
  public readonly scrollPosition: Signal<number> = this.top.asReadonly();
  public readonly wrappedLines: Signal<ReadonlyMap<number, number>> = computed(() => {
    this.version();
    this.wrapsVersion();

    return this.wraps()?.counts ?? CodeBlocks.noRows;
  });
  protected readonly reach: Signal<number> = computed(() => this.wrap() ? 0 : this.sidewaysRange());
  private readonly highlightEnd: Signal<number> = computed(() => {
    const row: LayoutRow | null = this.endRow();
    const fold: CodeFold | undefined = Object.isNull(row) ? undefined : this.lineFolds().get(row.line);
    const tail: number | null = Object.isUndefined(fold) ? null : FoldTails.lineOf(fold, this.lineCount());

    return Math.max(this.viewEnd(), Object.isNull(tail) ? 0 : tail + 1) + Resources.highlightAheadLines;
  });
  protected readonly offset: Signal<number> = computed(() => this.rowTop(this.firstRow()));
  protected readonly marked: Signal<boolean> = computed(() => this.decorations().any());
  protected readonly paired: Signal<boolean> = computed(() => this.decorations().any(t => !Object.isNull(t.numbering)));
  protected readonly foldable: Signal<boolean> = computed(() => this.folds().any());
  protected readonly rowed: Signal<boolean> = computed(() => this.marked() || this.foldable());
  protected readonly headed: Signal<boolean> = computed(() => {
    const lineCount: number = this.lineCount();

    return this.folds().any(t => t.headed && t.lineCount > 0 && t.startLine < lineCount);
  });
  protected readonly tailed: Signal<boolean> = computed(() => {
    const lineCount: number = this.lineCount();

    return this.folds().any(t => t.tailed && t.lineCount > 0 && t.startLine < lineCount);
  });
  // The width a wrapped row has for its text, the mark of a fold and the closing line after it.
  private readonly rowRoom: Signal<number> = computed(() => this.textWidth() + Math.max(Required.value(this.measure()).spaceWidth, this.markWidth()));
  protected readonly tailRoom: Signal<number | null> = computed(() => Object.isNull(this.wraps()) ? null : this.rowRoom() - this.markWidth());
  private readonly foldedRows: Signal<FoldedRows | null> = computed(() => {
    const hidden: readonly CodeBlock[] = this.plan().blocks.filter(t => t.fold?.headed ?? false);

    return hidden.length === 0 ? null : new FoldedRows(this.document(), hidden, this.wraps());
  });
  private readonly lineCount: Signal<number> = computed(() => {
    this.textVersion();

    return this.document().lineCount;
  });
  private readonly lineFolds: Signal<ReadonlyMap<number, CodeFold>> = computed(() => this.lineFoldsOf());
  protected readonly rows: Signal<readonly CodeRow[]> = computed(() => this.rowsOf());
  private readonly hoveredActions: Signal<CodeGutterActions | null> = computed(() => this.actionsAtPoint(this.pointerY()));
  protected readonly changeShapes: Signal<readonly ChangeShape[]> = computed(() => this.changeShapesOf());
  protected readonly barShapes: Signal<readonly BarShape[]> = computed(() => this.barShapesOf());
  // Without a background of its own the gutter can't cover the code scrolled beneath it, so the code ends at the gutter's edge, and each row's colors are one box beneath both.
  protected readonly spansGutter: Signal<boolean> = computed(() => this.transparent() && !this.textOnly());
  protected readonly codeClip: Signal<string | null> = computed(() => this.spansGutter() ? Resources.formatCodeClip(this.scrollLeft()) : null);
  protected readonly sideways: Signal<number> = computed(() => Math.abs(this.scrollLeft()));
  protected readonly barLeft: Signal<number> = this.scrollLeft.asReadonly();
  protected readonly barWidth: Signal<number> = this.viewportWidth.asReadonly();
  protected readonly selectionShapes: Signal<readonly CodeShape[]> = computed(() => this.selectionShapesOf());
  protected readonly caretShapes: Signal<readonly CodeShape[]> = computed(() => this.caretShapesOf());
  protected readonly primaryCaret: Signal<CodeShape> = computed(() => {
    this.selections();

    return this.caretOf(this.session().primary);
  });
  protected readonly resources: typeof Resources = Resources;
  protected readonly foldKind: CodeRowKind = CodeRowKind.Fold;
  protected readonly dropCaret: WritableSignal<CodeShape | null> = signal<CodeShape | null>(null);
  protected readonly searchOpen: WritableSignal<boolean> = signal<boolean>(false);
  protected readonly replaceOpen: WritableSignal<boolean> = signal<boolean>(false);
  protected readonly findScope: FindScope = new FindScope();
  protected readonly findScopeOffered: Signal<boolean> = computed(() => this.findScope.isOffered(this.document(), this.selections()));
  protected readonly findScopeShapes: Signal<readonly CodeShape[]> = computed(() => this.findScopeShapesOf());
  protected readonly searchSeed: WritableSignal<string> = signal<string>(Resources.empty);
  protected readonly search: Signal<TextSearch | null> = computed(() => CodeSearch.searchOf(this.query()));
  protected readonly results: Signal<SearchResults | null> = computed(() => {
    const search: TextSearch | null = this.search();

    return Object.isNull(search) ? null : new SearchResults(this.document(), search, this.findScope.current());
  });
  private readonly searched: Signal<SearchResults | null> = computed(() => {
    this.textVersion();

    return CodeSearch.searchSliceOf(this.results());
  }, { equal: () => false });
  protected readonly hasMatches: Signal<boolean> = computed(() => {
    this.version();
    this.searchProgress();
    const results: SearchResults | null = this.searched();

    return !Object.isNull(results) && (results.count > 0 || !results.complete);
  });
  protected readonly searchStatus: Signal<string> = computed(() => {
    this.version();
    this.selections();
    this.searchProgress();

    return CodeSearch.statusOf(this.query(), this.searched(), CodeSearch.rangeOf(this.session().primary));
  });
  protected readonly matchShapes: Signal<readonly MatchShape[]> = computed(() => this.matchShapesOf());

  public constructor() {
    const destroyRef: DestroyRef = inject(DestroyRef);
    inject(TokenStyleSheet).apply(inject(CodeEditorRegistries).registries.tokenTypes, Resources.tokenClassPrefix);
    this.keys.listen(t => this.keySequencePending.emit(t));
    if (!Object.isNull(this.coloring))
      destroyRef.onDestroy(this.coloring.join(this.isColoring, () => this.release()));
    // Runs before the coloring below and before the template draws the new document, so the lines on the screen are still the last one's.
    effect(() => {
      this.document();
      untracked(() => this.keepPicture());
    });
    effect(() => {
      this.document();
      untracked(() => this.findScope[Symbol.dispose]());
    });
    effect(onCleanup => {
      const session: EditorSession = this.session();
      onCleanup(this.document().onChange(change => {
        const before: IReadOnlyList<TextSelection> = session.selections;
        const isMoved: boolean = session.follow(change);
        this.findScope.followed(before, session.selections);
        this.releaseTop();
        this.version.update(t => t + 1);
        this.textVersion.update(t => t + 1);
        if (isMoved)
          this.selectionsFollow.emit(session.selections);
      }));
    });
    effect(onCleanup => {
      const tokenizer: ILineTokenizer | null = this.tokenizer();
      const document: TextDocument = this.document();
      if (Object.isNull(tokenizer)) {
        this.colors.set(null);

        return;
      }
      const cache: TokenCache = new TokenCache(document, tokenizer);
      const colors: ViewColors = new ViewColors(document, tokenizer, cache);
      const ticker: BackgroundTicker = new BackgroundTicker(document, hasTime => {
        if (this.awaitsColors(colors)) {
          if (!this.prepareWithin(colors, hasTime))
            return true;
          CodeEditorComponent.USED_TOKENIZERS.add(tokenizer);
        }
        const from: number = cache.validLineCount;
        const more: boolean = cache.advance(hasTime, untracked(this.highlightEnd));
        this.onTokens(from, cache.validLineCount);

        return more;
      });
      this.colors.set(colors);
      this.isTokenizerUsed = CodeEditorComponent.USED_TOKENIZERS.has(tokenizer);
      this.highlightTicker = ticker;
      onCleanup(() => {
        this.highlightTicker = null;
        this.prepared.set(null);
        this.colorWith(null);
        ticker[Symbol.dispose]();
        cache[Symbol.dispose]();
      });
    });
    effect(() => {
      const colors: ViewColors | null = this.colors();
      this.highlightEnd();
      if (!this.hasRows())
        return;
      untracked(() => {
        const deadline: number = performance.now() + Resources.firstColoringMilliseconds;
        if (!Object.isNull(colors) && this.awaitsColors(colors) && !(this.isTokenizerUsed && this.prepareWithin(colors, () => performance.now() < deadline)))
          this.awaitColors();
        this.highlightTicker?.resume();
      });
    });
    effect(() => {
      const prepared: ViewColors | null = this.prepared();
      const isWaiting: boolean = this.coloring?.isColoring() === true;
      untracked(() => {
        if (Object.isNull(prepared) || this.colored() === prepared)
          return;
        if (isWaiting)
          this.awaitColors();
        else
          this.colorWith(prepared);
      });
    });
    // An observer reports after a frame's callbacks, among which a tokenizer can still arrive, and right before its paint: the lines drawn then are seen.
    effect(onCleanup => {
      this.document();
      if (!this.hasRows() || this.held())
        return;
      const observer: ResizeObserver = new ResizeObserver(() => {
        observer.disconnect();
        this.isSeen = true;
        this.isHoldSpent = true;
        this.picture = null;
      });
      observer.observe(this.scroller().nativeElement);
      onCleanup(() => observer.disconnect());
    });
    afterRenderEffect(onCleanup => {
      const picture: HTMLDivElement | null = this.held() ? this.picture : null;
      if (Object.isNull(picture))
        return;
      this.scroller().nativeElement.after(picture);
      picture.scrollTo(this.pictureLeft, this.pictureTop);
      onCleanup(() => picture.remove());
    });
    effect(onCleanup => {
      const results: SearchResults | null = this.results();
      const ticker: BackgroundTicker | null = Object.isNull(results) ? null : new BackgroundTicker(this.document(), hasTime => {
        const more: boolean = results.advance(hasTime);
        this.searchProgress.update(t => t + 1);
        this.seekPending();

        return more;
      });
      onCleanup(() => {
        ticker?.[Symbol.dispose]();
        results?.[Symbol.dispose]();
      });
    });
    effect(() => {
      this.session().readOnly = this.readOnly();
    });
    effect(onCleanup => {
      const document: TextDocument = this.document();
      const measure: TextMeasure | null = this.measure();
      const width: number = this.wrap() ? this.textWidth() : 0;
      const wraps: LineWraps | null = Object.isNull(measure) || width === 0 ? null : new LineWraps(document, new LineBreaker(measure, width), t => this.onWraps(t));
      untracked(() => this.wrapWith(document, wraps));
      const ticker: BackgroundTicker | null = Object.isNull(wraps) ? null : new BackgroundTicker(document, hasTime => wraps.advance(hasTime));
      onCleanup(() => {
        ticker?.[Symbol.dispose]();
        wraps?.[Symbol.dispose]();
      });
    });
    effect(() => {
      const lines: readonly number[] = this.linesInView();
      untracked(() => this.wraps()?.ensureLines(lines));
    });
    effect(() => {
      this.session().caretRows = this.foldedRows() ?? this.wraps();
    });
    effect(() => {
      const view: FoldedView = new FoldedView(this.document(), this.folds(), this.foldedRows(), this.selections());
      untracked(() => this.keepCaretsShown(view));
    });
    effect(() => {
      const history: UndoHistory = this.history();
      history.limit = this.registries.settings.get(CoreSettings.undoLimit);
      history.groupMilliseconds = this.registries.settings.get(CoreSettings.undoGroupMilliseconds);
    });
    effect(() => {
      this.selections();
      if (Object.isNull(this.composing()))
        this.syncInput();
    });
    effect(() => {
      this.selections();
      if (this.focused())
        untracked(() => this.blink.restart());
      else
        untracked(() => this.blink.stop());
    });
    afterRenderEffect(() => {
      this.ratio();
      untracked(() => this.resync());
    });
    afterRenderEffect(() => {
      const measure: TextMeasure | null = this.measure();
      this.digits();
      this.marked();
      this.paired();
      this.foldable();
      this.actionStrip();
      this.rows();
      this.wrap();
      this.markProbe();
      const width: number = this.viewportWidth();
      if (Object.isNull(measure) || width === 0)
        return;
      untracked(() => this.measureText(measure.inset, width));
    });
    afterRenderEffect(() => {
      this.layout();
      untracked(() => this.restoreTop());
    });
    afterRenderEffect(() => {
      const position: TextPosition | null = this.due();
      if (Object.isNull(position))
        return;
      this.due.set(null);
      untracked(() => this.reveal(position));
    });
    afterRenderEffect(() => {
      this.sidewaysRange();
      untracked(() => this.followAgain());
    });
    afterRenderEffect(() => {
      const place: CodePlace | null = this.waitingPlace();
      if (!Object.isNull(place) && this.lineHeight() > 0 && this.viewportHeight() > 0)
        untracked(() => this.showWaiting(place));
    });
    afterRenderEffect(() => {
      this.rows();
      this.ownRange();
      if (this.isPlaced)
        untracked(() => this.followAgain());
    });
    afterRenderEffect(() => {
      if (!this.textOnly())
        return;
      this.rows();
      this.viewportWidth();
      untracked(() => this.measureWidth(this.scroller().nativeElement));
    });
    afterNextRender(() => {
      const probe: HTMLSpanElement = this.probe().nativeElement;
      const content: HTMLDivElement = this.content().nativeElement;
      this.measure.set(new TextMeasure(probe, content));
      const scroller: HTMLDivElement = this.scroller().nativeElement;
      const observer: ResizeObserver = new ResizeObserver(() => this.measureViewport(scroller));
      observer.observe(scroller);
      const fontObserver: ResizeObserver = new ResizeObserver(() => this.measureFont(probe, content));
      fontObserver.observe(probe);
      this.measureViewport(scroller);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        fontObserver.disconnect();
      });
    });
    destroyRef.onDestroy(() => this.stopDrag?.());
    destroyRef.onDestroy(() => this.findScope[Symbol.dispose]());
    destroyRef.onDestroy(() => this.blink[Symbol.dispose]());
  }

  public focus(): void {
    (this.textOnly() ? this.scroller() : this.textInput()).nativeElement.focus({ preventScroll: true });
  }

  public select(selections: IReadOnlyList<TextSelection>): void {
    this.session().select(selections);
    this.changed();
  }

  public caret(): TextPosition {
    return this.session().primary.head;
  }

  public hasFocus(): boolean {
    const region: HTMLDivElement = this.scroller().nativeElement;

    return this.focused() || this.textOnly() && region.contains(region.ownerDocument.activeElement);
  }

  public refreshTokens(): void {
    this.tokensVersion.update(t => t + 1);
  }

  public hoverAt(clientY: number | null): void {
    this.pointerY.set(clientY);
  }

  public place(): CodePlace | null {
    return untracked(() => this.waitingPlace() ?? this.placeInView());
  }

  public showPlace(place: CodePlace | null): void {
    this.awaited = null;
    this.waitingPlace.set(place);
    if (!Object.isNull(place))
      return;
    this.scrollTo(0);
    this.scrollSidewaysTo(0);
    this.isPlaced = true;
  }

  public scrollTo(top: number): void {
    if (Math.abs(this.clampedTop(top) - this.top()) > Resources.scrollStepPixels)
      this.awaited = null;
    this.showTop(top);
  }

  public keepTop(): void {
    const row: number = Math.floor(this.top() / this.lineHeight() + Resources.measureTolerance);
    if (!Object.isNull(this.keptTop) || !(row > 0))
      return;
    this.keptTop = TopRow.of(this.layout(), this.wraps(), Math.min(this.layout().rowCount - 1, row));
    this.keptRest = Math.max(0, this.top() - row * this.lineHeight());
    this.keptAt = this.top();
  }

  public releaseTop(): void {
    this.keptTop = null;
    this.isPlaced = false;
  }

  public scrollSidewaysTo(left: number): void {
    if (Math.abs(left - this.scroller().nativeElement.scrollLeft) > Resources.scrollStepPixels)
      this.awaited = null;
    this.followed = left;
    this.follow();
  }

  protected onAction(bar: CodeBar, action: CodeBarAction): void {
    this.barAction.emit(new CodeBarActionEvent(bar, action));
  }

  protected showsActions(row: CodeRow): boolean {
    const actions: CodeGutterActions | null = row.marker?.actions ?? null;

    return !Object.isNull(actions) && (actions.shown || actions === this.hoveredActions());
  }

  protected runShown(row: CodeRow): boolean {
    return (row.marker?.actions ?? row.marker?.group)?.shown === true;
  }

  protected onGutterAction(marker: CodeGutterMarker, action: CodeGutterAction): void {
    this.gutterAction.emit(new CodeGutterActionEvent(marker, action));
  }

  protected onFoldToggle(event: MouseEvent, fold: CodeFold): void {
    event.preventDefault();
    event.stopPropagation();
    this.foldToggle.emit(fold);
  }

  protected onScroll(): void {
    const scroller: HTMLDivElement = this.scroller().nativeElement;
    if (this.isClamped(scroller))
      this.showFrom(this.top());
    else if (scroller.scrollTop !== this.scrollTop()) {
      const from: number = this.isMoved ? this.top() - this.scale().topOf(this.scrollTop()) : 0;
      this.awaited = null;
      this.releaseTop();
      this.scrollTop.set(scroller.scrollTop);
      this.top.set(this.clampedTop(from + this.scale().topOf(scroller.scrollTop)));
    }
    const isTold: boolean = this.toldAt === this.top();
    this.toldAt = null;
    if (!isTold && this.keptTop?.isBlank !== true && !this.isPlaced)
      this.scrollChange.emit(this.top());
    if (scroller.scrollLeft !== this.scrollLeft()) {
      if (scroller.scrollLeft !== this.revealedLeft)
        this.awaited = null;
      this.followed = null;
      this.scrollLeft.set(scroller.scrollLeft);
      this.sidewaysScroll.emit(scroller.scrollLeft);
    }
    this.revealedLeft = null;
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (event.isComposing)
      return;
    const before: IReadOnlyList<TextSelection> = this.session().selections;
    const press: KeyPress = new KeyPress(event.key, event.code, event.shiftKey, event.ctrlKey, event.altKey, event.metaKey);
    const result: KeyDispatchResult = this.keys.dispatch(press, this.contextAt(event.timeStamp));
    if (result === KeyDispatchResult.None)
      return;
    event.preventDefault();
    if (this.session().selections !== before)
      this.changed();
  }

  protected onScrollerKeyDown(event: KeyboardEvent): void {
    if (event.target === this.scroller().nativeElement && (event.ctrlKey || event.altKey || event.metaKey))
      this.onKeyDown(event);
  }

  protected onScrollerCopy(event: ClipboardEvent): void {
    if (event.target === this.scroller().nativeElement)
      this.onCopy(event);
  }

  protected onBeforeInput(event: InputEvent): void {
    if (event.isComposing)
      return;
    event.preventDefault();
    switch (event.inputType) {
      case Resources.inputInsertText:
      case Resources.inputInsertReplacementText:
        this.session().type(Required.value(event.data), event.timeStamp);
        break;
      case Resources.inputInsertLineBreak:
      case Resources.inputInsertParagraph:
        this.registries.commands.run(CoreCommands.newLine.id, this.contextAt(event.timeStamp));
        break;
      default:
        return;
    }
    this.changed();
  }

  protected onCompositionStart(): void {
    this.composing.set(Resources.empty);
  }

  protected onCompositionUpdate(event: CompositionEvent): void {
    this.composing.set(event.data);
  }

  protected onCompositionEnd(event: CompositionEvent): void {
    this.composing.set(null);
    if (!String.isNullOrEmpty(event.data))
      this.session().type(event.data, event.timeStamp);
    this.changed();
  }

  protected onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const text: string = Required.value(event.clipboardData).getData(Resources.plainText);
    if (String.isNullOrEmpty(text))
      return;
    this.session().paste(text, event.timeStamp);
    this.changed();
  }

  protected onCopy(event: ClipboardEvent): void {
    this.copyInto(event, this.session().selectedText());
  }

  protected onCut(event: ClipboardEvent): void {
    this.copyInto(event, this.session().cut(event.timeStamp));
    this.changed();
  }

  protected onBlur(): void {
    this.focused.set(false);
    this.keys.cancel();
  }

  protected onMouseDown(event: MouseEvent): void {
    this.keys.cancel();
    if (event.button !== 0)
      return;
    event.preventDefault();
    if (event.detail < Resources.wordClicks)
      this.pressed = null;
    this.pressed = this.pressedAt(event);
    const { character }: PressedPlace = this.pressed;
    const block: CodeBlock | null = this.rowAtPoint(event.clientY).block;
    if (!Object.isNull(block) && !Object.isNull(block.fold)) {
      this.foldToggle.emit(block.fold);

      return;
    }
    const position: TextPosition = this.positionAt(event.clientX, event.clientY);
    this.stopDrag?.();
    this.dragsFromCode.set(event.target instanceof Element && Object.isNull(event.target.closest(Resources.gutterSelector)));
    this.focus();
    const kept: IReadOnlyList<TextSelection> = event.altKey ? this.session().selections : CodeEditorComponent.NO_SELECTIONS;
    const selected: TextRange = CodeSearch.rangeOf(this.session().primary);
    const isUnit: boolean = !Object.isNull(character) && event.detail >= Resources.wordClicks;
    if (!isUnit && !event.altKey && !event.shiftKey && !this.readOnly() && this.session().selections.count() === 1 &&
      position.compareTo(selected.start) > 0 && position.compareTo(selected.end) < 0) {
      this.moveSelected(selected);

      return;
    }
    const move: (moved: MouseEvent) => void = isUnit ? this.selectUnitsFrom(character, event, kept) : this.selectFrom(position, event, kept);
    const owner: Document = this.textInput().nativeElement.ownerDocument;
    const stop: () => void = () => {
      owner.removeEventListener(Resources.mouseMove, move);
      owner.removeEventListener(Resources.mouseUp, release);
      this.dragsFromCode.set(false);
      this.stopDrag = null;
    };
    const release: (released: MouseEvent) => void = released => {
      if (released.button === 0)
        stop();
    };
    owner.addEventListener(Resources.mouseMove, move);
    owner.addEventListener(Resources.mouseUp, release);
    this.stopDrag = stop;
  }

  // Places the caret a press asks for, and tells what a drag after it does.
  private selectFrom(position: TextPosition, pressed: MouseEvent, kept: IReadOnlyList<TextSelection>): (moved: MouseEvent) => void {
    this.session().placeCaret(position, pressed.shiftKey, pressed.altKey);
    this.changed(position);
    const anchor: TextPosition = pressed.altKey ? position : this.session().primary.anchor;

    return moved => {
      const head: TextPosition = this.positionAt(moved.clientX, moved.clientY);
      this.session().select(new List<TextSelection>(kept.append(new TextSelection(anchor, head))));
      this.changed(head);
    };
  }

  // Selects the word or line at a character, and tells what a drag after the press does. The view shows the character under the pointer, not the caret, which may be
  // past the line's end.
  private selectUnitsFrom(character: TextPosition, pressed: MouseEvent, kept: IReadOnlyList<TextSelection>): (moved: MouseEvent) => void {
    const session: EditorSession = this.session();
    const unit: SelectionUnit = pressed.detail === Resources.wordClicks ? SelectionUnit.Word : SelectionUnit.Line;
    const { anchor }: TextSelection = session.primary;
    const from: TextRange = pressed.shiftKey && !pressed.altKey ? new TextRange(anchor, anchor) : session.unitAt(unit, character);
    const select = (event: MouseEvent): void => {
      const place: PressedPlace = this.pressedAt(event);
      if (place !== this.pressed)
        this.pressed = null;
      const to: TextPosition | null = place.character;
      const shown: TextPosition = to ?? this.positionAt(event.clientX, event.clientY);
      session.selectUnits(Object.isNull(to) ? null : unit, from, shown, kept);
      this.changed(shown);
    };
    select(pressed);

    return select;
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    const data: DataTransfer | null = event.dataTransfer;
    if (Object.isNull(data))
      return;
    const accepted: boolean = !this.readOnly() && CodeEditorComponent.isText(data);
    data.dropEffect = accepted ? Resources.copyEffect : Resources.noEffect;
    this.dropCaret.set(accepted ? this.caretOf(new TextSelection(this.positionAt(event.clientX, event.clientY))) : null);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dropCaret.set(null);
    const data: DataTransfer | null = event.dataTransfer;
    if (Object.isNull(data) || !CodeEditorComponent.isText(data) || !this.session().drop(this.positionAt(event.clientX, event.clientY),
      data.getData(Resources.plainText), event.timeStamp))
      return;
    this.focus();
    this.changed();
  }

  protected onQuery(query: SearchQuery): void {
    this.query.set(query);
    this.searchSeed.set(query.text);
    this.seekFrom(false, true);
  }

  protected findNext(): void {
    this.seekFrom(true, true);
  }

  protected findPrevious(): void {
    this.seekFrom(false, false);
  }

  protected replaceOne(text: string): void {
    const results: SearchResults | null = this.results();
    if (Object.isNull(results))
      return;
    const range: TextRange = CodeSearch.rangeOf(this.session().primary);
    if (results.indexOf(range) !== -1)
      this.replaceIn(results, new List<TextRange>([range]), text);
    this.changed();
    this.findNext();
  }

  protected replaceEvery(text: string): void {
    const results: SearchResults | null = this.results();
    if (Object.isNull(results))
      return;
    this.replaceIn(results, results.all(), text);
    this.changed();
  }

  protected toggleFindScope(): void {
    this.findScope.toggle(this.document(), this.session().selections);
    if (this.findScope.isOn())
      this.seekFrom(false, true);
  }

  protected toggleReplace(): void {
    this.replaceOpen.update(t => !t);
  }

  protected closeSearch(): void {
    this.pendingMatch = null;
    this.findScope[Symbol.dispose]();
    this.searchOpen.set(false);
    this.query.set(null);
    this.focus();
  }

  private copyInto(event: ClipboardEvent, text: string): void {
    if (String.isNullOrEmpty(text))
      return;
    event.preventDefault();
    Required.value(event.clipboardData).setData(Resources.plainText, text);
  }

  private toggleFold(shortcut: FoldShortcut): void {
    const lineCount: number = this.lineCount();
    const fold: CodeFold | null = FoldShortcuts.foldAt(this.folds().where(t => t.startLine < lineCount).toList(), this.session().primary.head.line, shortcut);
    if (Object.isNull(fold))
      return;
    this.awaited = new AwaitedReveal(this.session().selections, this.session().primary.head, fold);
    this.foldToggle.emit(fold);
  }

  // A fold that closes over the caret puts it at the end of the line that heads the fold, and a selection that ends in it keeps the part in view. A caret or a selection that
  // comes to end inside a closed fold, as by a find or an edit, asks the owner to open it.
  private keepCaretsShown(view: FoldedView): void {
    const before: FoldedView | null = this.foldedView?.document === view.document ? this.foldedView : null;
    this.foldedView = view;
    const kept: IReadOnlyList<TextSelection> = view.keptSince(before);
    if (TextSelection.allEqual(view.selections, kept))
      for (const fold of view.openedSince(before))
        this.foldToggle.emit(fold);
    else {
      const awaited: AwaitedReveal | null = this.awaited?.selections === view.selections ? this.awaited : null;
      this.session().select(kept);
      this.version.update(t => t + 1);
      const selections: IReadOnlyList<TextSelection> = this.session().selections;
      this.awaited = Object.isNull(awaited) ? null : new AwaitedReveal(selections, this.session().primary.head, awaited.fold);
      this.selectionsChange.emit(selections);
    }
    this.endAwaited(view, before);
  }

  // The place an action leads to is brought into view once the fold a key asked for has changed or no fold hides the place, unless the selection or the view moved on since.
  private endAwaited(view: FoldedView, before: FoldedView | null): void {
    const awaited: AwaitedReveal | null = this.awaited;
    if (Object.isNull(awaited))
      return;
    const isCurrent: boolean = awaited.selections === this.session().selections;
    const isWaiting: boolean = Object.isNull(awaited.fold) ? awaited.selections === view.selections && view.over.length > 0 : view.holds(awaited.fold);
    if (isCurrent && isWaiting)
      return;
    this.awaited = null;
    if (isCurrent && !Object.isNull(before) && before.folds !== view.folds)
      this.due.set(awaited.position);
  }

  private contextAt(time: number): CommandContext {
    const session: EditorSession = this.session();
    const features: EditorFeatureSet = new EditorFeatureSet();
    features.provide(EditorFeatures.session, session);
    features.provide(CodeEditorFeatures.view, this.view);
    this.conditions.set(CoreConditions.readOnly, this.readOnly());
    this.conditions.set(CoreConditions.tabIndents, this.tabIndents());
    this.conditions.set(CoreConditions.hasSelection, session.selections.any(t => !t.anchor.equals(t.head)));
    this.conditions.set(CoreConditions.hasMultipleSelections, session.selections.count() > 1);
    this.conditions.set(CodeEditorFeatures.findVisible, this.searchOpen());

    return new CommandContext(this.registries, this.conditions, features, null, time, Math.floor(this.viewportHeight() / this.lineHeight()));
  }

  private openSearch(replace: boolean): void {
    const selected: string = this.session().selectedText();
    const seed: string = !String.isNullOrEmpty(selected) && !selected.includes(Resources.lineFeed) ? selected : this.searchSeed();
    this.replaceOpen.set(replace && !this.readOnly());
    this.searchSeed.set(seed);
    const bar: FindBarComponent | undefined = this.findBar();
    if (Object.isUndefined(bar))
      this.searchOpen.set(true);
    else
      bar.open(seed);
  }

  private moveSelected(selected: TextRange): void {
    const owner: Document = this.textInput().nativeElement.ownerDocument;
    const listening: AbortController = new AbortController();
    let moved: boolean = false;
    const end: () => void = () => {
      listening.abort();
      this.dropCaret.set(null);
      this.dragsFromCode.set(false);
      this.stopDrag = null;
    };
    owner.addEventListener(Resources.mouseMove, event => {
      moved = true;
      this.dropCaret.set(this.caretOf(new TextSelection(this.positionAt(event.clientX, event.clientY))));
    }, { signal: listening.signal });
    owner.addEventListener(Resources.mouseUp, event => {
      if (event.button !== 0)
        return;
      end();
      const position: TextPosition = this.positionAt(event.clientX, event.clientY);
      if (moved)
        this.session().moveText(selected, position, event.timeStamp);
      else
        this.session().placeCaret(position, false, false);
      this.changed();
    }, { signal: listening.signal });
    this.stopDrag = end;
  }

  private replaceIn(results: SearchResults, matches: IReadOnlyList<TextRange>, text: string): void {
    const session: EditorSession = this.session();
    const before: IReadOnlyList<TextSelection> = session.selections;
    session.replace(results.search.replaceEdits(this.document(), matches, text), performance.now());
    this.findScope.followed(before, session.selections);
  }

  private seekFrom(isFromEnd: boolean, isForward: boolean): void {
    const primary: TextSelection = this.session().primary;
    const range: TextRange = CodeSearch.rangeOf(primary);
    this.searched();
    this.seek(new MatchRequest(primary, isFromEnd ? range.end : range.start, isForward));
  }

  private seekPending(): void {
    const pending: MatchRequest | null = this.pendingMatch;
    if (!Object.isNull(pending) && pending.from.equals(this.session().primary))
      this.seek(pending);
    else
      this.pendingMatch = null;
  }

  private seek(request: MatchRequest): void {
    const results: SearchResults | null = this.results();
    this.pendingMatch = null;
    if (Object.isNull(results))
      return;
    const match: TextRange | null = request.foundIn(results);
    if (Object.isNull(match) && !results.complete)
      this.pendingMatch = request;
    this.goTo(match);
  }

  private goTo(match: TextRange | null): void {
    if (Object.isNull(match))
      return;
    this.findScope.keep(this.document(), this.session().selections);
    this.session().select(new List<TextSelection>([new TextSelection(match.start, match.end)]));
    this.findScope.moved(this.session().selections);
    this.changed();
  }

  private matchShapesOf(): readonly MatchShape[] {
    const results: SearchResults | null = this.results();
    if (Object.isNull(results))
      return [];
    this.version();
    this.selections();
    const rows: readonly number[] = Array.from({ length: this.lastRow() - this.firstRow() }, (_, i) => this.firstRow() + i);

    return CodeSearch.shapesOf(results, this.document(), this.layout(), rows, Required.value(this.measure()), CodeSearch.rangeOf(this.session().primary), this.shift(), this.wraps(),
      t => this.tailAt(t));
  }

  private changed(shown: TextPosition = this.session().primary.head): void {
    this.version.update(t => t + 1);
    const selections: IReadOnlyList<TextSelection> = this.session().selections;
    this.awaited = new AwaitedReveal(selections, shown);
    this.selectionsChange.emit(selections);
    this.reveal(this.session().selections === selections ? shown : this.session().primary.head);
  }

  private reveal(shown: TextPosition): void {
    const measure: TextMeasure | null = this.measure();
    if (Object.isNull(measure))
      return;
    this.breakAround(shown.line);
    const scroller: HTMLDivElement = this.scroller().nativeElement;
    const caret: CodeShape = this.caretOf(new TextSelection(shown));
    const top: number = caret.top + this.shift();
    if (top < this.top())
      this.moveTo(top);
    else if (top + caret.height > this.top() + this.visibleHeight(scroller))
      this.moveTo(top + caret.height - this.visibleHeight(scroller));
    if (this.wrap())
      return;
    const start: number = this.content().nativeElement.offsetLeft + measure.inset;
    if (caret.left < scroller.scrollLeft)
      scroller.scrollLeft = caret.left;
    else if (start + caret.left + measure.spaceWidth > scroller.scrollLeft + scroller.clientWidth)
      scroller.scrollLeft = start + caret.left + measure.spaceWidth - scroller.clientWidth;
    this.revealedLeft = scroller.scrollLeft;
  }

  private scrollRows(rows: number): void {
    this.awaited = null;
    if (this.hasScrolled())
      this.onScroll();
    this.moveTo(this.top() + rows * this.lineHeight());
  }

  // Tells the scroll now, and not again by the browser's event a frame later, when a view beside this one may already have put it back or gone on.
  private moveTo(top: number): void {
    const from: number = this.top();
    this.showTop(top);
    if (this.top() === from)
      return;
    this.toldAt = this.top();
    this.scrollChange.emit(this.top());
  }

  private syncInput(): void {
    const element: HTMLTextAreaElement = this.textInput().nativeElement;
    const document: TextDocument = this.document();
    const primary: TextSelection = this.session().primary;
    const first: number = Math.max(0, primary.head.line - Resources.inputContextLines);
    const last: number = Math.min(document.lineCount - 1, primary.head.line + Resources.inputContextLines);
    const lines: string[] = [];
    for (let line: number = first; line <= last; line++)
      lines.push(document.lineText(line));
    element.value = lines.join(Resources.lineFeed);
    const offsetOf = (position: TextPosition): number => {
      if (position.line < first)
        return 0;
      if (position.line > last)
        return element.value.length;

      return lines.slice(0, position.line - first).reduce((sum, t) => sum + t.length + Resources.lineFeed.length, 0) + position.column;
    };
    const anchor: number = offsetOf(primary.anchor);
    const head: number = offsetOf(primary.head);
    element.setSelectionRange(Math.min(anchor, head), Math.max(anchor, head), anchor > head ? Resources.backward : Resources.forward);
  }

  private tailAt(row: number): PlacedTail | null {
    const shown: CodeRow | undefined = this.rows()[row - this.firstRow()];
    const tail: CodeTail | null = shown?.tail ?? null;
    if (Object.isUndefined(shown) || Object.isNull(tail))
      return null;

    return new PlacedTail(tail, Required.value(this.measure()).x(shown.text, shown.text.length) + this.markWidth(), this.tailRoom() ?? Number.POSITIVE_INFINITY);
  }

  // The edge of a character nearest to the point.
  private positionAt(clientX: number, clientY: number): TextPosition {
    return this.placeAt(clientX, clientY, (measure, text, x) => measure.columnAt(text, x));
  }

  // The start of the character under the point, or of its row's last one past the row's end.
  private characterAt(clientX: number, clientY: number): TextPosition {
    return this.placeAt(clientX, clientY, (measure, text, x) => Math.max(0, Math.min(measure.columnWithin(text, x), text.length - 1)));
  }

  // What a press or a move of the pointer is on. Near the first of a row of clicks it is what that one was on, which the view may have scrolled since to show the caret.
  private pressedAt(event: MouseEvent): PressedPlace {
    const { clientX, clientY }: MouseEvent = event;

    return this.pressed?.isAt(clientX, clientY) === true ? this.pressed
      : new PressedPlace(clientX, clientY, Object.isNull(this.rowAtPoint(clientY).block) ? this.characterAt(clientX, clientY) : null);
  }

  private placeAt(clientX: number, clientY: number, columnAt: (measure: TextMeasure, text: string, x: number) => number): TextPosition {
    const measure: TextMeasure = Required.value(this.measure());
    const document: TextDocument = this.document();
    const rect: DOMRect = this.content().nativeElement.getBoundingClientRect();
    const item: LayoutRow = this.rowAtPoint(clientY);
    if (Object.isNull(item.block)) {
      const text: string = document.lineText(item.line);
      const piece: RowPiece = this.pieceOf(item, text);

      return new TextPosition(item.line, piece.columnOf(text, piece.start + columnAt(measure, text.slice(piece.start, piece.end), clientX - rect.left - measure.inset)));
    }
    const line: number = Math.min(item.line, document.lineCount - 1);

    return new TextPosition(line, line === item.line ? 0 : document.lineText(line).length);
  }

  private rowAtPoint(clientY: number): LayoutRow {
    return this.layout().rowAt(this.rowIndexAt(clientY));
  }

  private rowIndexAt(clientY: number): number {
    const top: number = this.content().nativeElement.getBoundingClientRect().top;

    return Math.min(this.layout().rowCount - 1, Math.max(0, Math.floor((clientY - top + this.shift()) / Required.value(this.measure()).lineHeight)));
  }

  private actionsAtPoint(clientY: number | null): CodeGutterActions | null {
    if (Object.isNull(clientY) || Object.isNull(this.measure()))
      return null;
    const marker: CodeGutterMarker | null | undefined = this.rows()[this.rowIndexAt(clientY) - this.firstRow()]?.marker;

    return marker?.actions ?? marker?.group ?? null;
  }

  private resync(): void {
    if (this.hasScrolled())
      this.onScroll();
    else
      this.showFrom(this.top());
  }

  private hasScrolled(): boolean {
    return Math.abs(this.scroller().nativeElement.scrollTop - this.scrollTop()) > Resources.scrollStepPixels;
  }

  private showTop(top: number): void {
    if (Math.abs(this.clampedTop(top) - this.keptAt) > Resources.scrollStepPixels)
      this.releaseTop();
    this.showFrom(top);
  }

  private showFrom(top: number): void {
    const scroller: HTMLDivElement = this.scroller().nativeElement;
    const shown: number = this.clampedTop(top);
    scroller.scrollTop = this.scale().scrollTopOf(shown);
    this.scrollTop.set(scroller.scrollTop);
    this.top.set(shown);
  }

  private wrapWith(document: TextDocument, wraps: LineWraps | null): void {
    const kept: boolean = this.wrappedDocument === document;
    this.wrappedDocument = document;
    if (!kept)
      this.releaseTop();
    if (this.wraps() === wraps)
      return;
    if (kept && this.lineHeight() > 0)
      this.holdTop(() => this.wraps.set(wraps));
    else
      this.wraps.set(wraps);
  }

  private onWraps(change: () => void): void {
    untracked(() => this.holdTop(() => {
      change();
      this.wrapsVersion.update(t => t + 1);
    }));
  }

  private holdTop(change: () => void): void {
    if (this.hasScrolled())
      this.onScroll();
    this.keepTop();
    change();
    this.isMoved = true;
    const row: number | null = this.keptTop?.rowIn(this.layout(), this.wraps()) ?? null;
    if (Object.isNull(row))
      return;
    this.top.set(this.clampedTop(row * this.lineHeight() + this.keptRest));
    this.keptAt = this.top();
  }

  private breakAround(line: number): void {
    const reach: number = Math.ceil(this.viewportHeight() / this.lineHeight()) + Resources.marginLines;
    this.wraps()?.ensure(Math.max(0, line - reach), Math.min(this.document().lineCount, line + reach + 1));
  }

  private restoreTop(): void {
    const isMoved: boolean = this.isMoved;
    if ((isMoved || !Object.isNull(this.keptTop)) && this.hasScrolled() && !this.isClamped(this.scroller().nativeElement))
      this.onScroll();
    this.isMoved = false;
    const row: number | null = this.keptTop?.rowIn(this.layout(), this.wraps()) ?? null;
    if (!Object.isNull(row)) {
      this.showFrom(row * this.lineHeight() + this.keptRest);
      this.keptAt = this.top();
    } else if (isMoved)
      this.showFrom(this.top());
  }

  private placeInView(): CodePlace | null {
    const lineHeight: number = this.lineHeight();
    if (lineHeight === 0 || this.top() === 0 && this.scrollLeft() === 0)
      return null;
    const row: number = Math.min(this.layout().rowCount - 1, Math.floor(this.top() / lineHeight + Resources.measureTolerance));

    return CodePlace.of(TopRow.of(this.layout(), this.wraps(), row), this.document().lineCount, Math.max(0, this.top() / lineHeight - row),
      this.scrollLeft() / Required.value(this.measure()).spaceWidth);
  }

  private showWaiting(place: CodePlace): void {
    this.waitingPlace.set(null);
    if (place.line >= this.document().lineCount + (Object.isNull(place.embeddedLine) ? 0 : 1))
      return;
    this.scrollTop.set(this.scroller().nativeElement.scrollTop);
    this.breakAround(place.line);
    this.keptTop = place.top;
    this.keptRest = place.rest * this.lineHeight();
    this.isPlaced = true;
    this.restoreTop();
    this.scrollSidewaysTo(place.left * Required.value(this.measure()).spaceWidth);
  }

  private pieceOf(item: LayoutRow, text: string): RowPiece {
    return RowPiece.at(this.wraps()?.startsOf(item.line) ?? LineBreaker.unbroken, item.piece, text.length);
  }

  private pieceHolding(position: TextPosition, text: string): RowPiece {
    return RowPiece.holding(this.wraps()?.startsOf(position.line) ?? LineBreaker.unbroken, position.column, text.length);
  }

  private rowOf(position: TextPosition): number {
    const layout: RowLayout = this.layout();
    const { line, column }: TextPosition = this.standOf(position);
    const row: number = layout.rowOfLine(line);

    return layout.shows(line, row) ? row + this.pieceHolding(new TextPosition(line, column), this.document().lineText(line)).index : row;
  }

  // Where a caret is drawn: at the end of the line that heads the fold which hides it, as for the end of a selection of everything.
  private standOf(position: TextPosition): TextPosition {
    return this.foldedRows()?.standOf(position, false) ?? position;
  }

  private isClamped(scroller: HTMLDivElement): boolean {
    const largest: number = this.scale().height - this.visibleHeight(scroller);

    return this.scrollTop() > largest && scroller.scrollTop >= largest - Resources.scrollStepPixels;
  }

  private clampedTop(top: number): number {
    return Math.min(Math.max(0, top), Math.max(0, this.layout().rowCount * this.lineHeight() - this.visibleHeight(this.scroller().nativeElement)));
  }

  private rowTop(row: number): number {
    return row * this.lineHeight() - this.shift();
  }

  private isShown(row: number): boolean {
    return row >= this.firstRow() && row < this.lastRow();
  }

  private linesInView(): readonly number[] {
    return this.itemsInView().filter(t => Object.isNull(t.block)).map(t => t.line);
  }

  private itemsInView(): readonly LayoutRow[] {
    const layout: RowLayout = this.layout();
    const items: LayoutRow[] = [];
    for (let row: number = this.firstRow(); row < this.lastRow(); row++)
      items.push(layout.rowAt(row));

    return items;
  }

  // A new cache tokenizes the lines in view in slices, since a grammar's first lines take long, and all of them are colored together once ready,
  // in the same frame as those of the other views in its coloring scope.
  // Once a view was colored by a tokenizer, the next one's first slice runs before it is drawn, so lines ready within it are drawn once.
  // A view not measured yet has no lines to color.
  private awaitsColors(colors: ViewColors): boolean {
    return untracked(this.prepared) !== colors && untracked(this.hasRows);
  }

  private prepareWithin(colors: ViewColors, hasTime: () => boolean): boolean {
    if (colors.cache.prepare(new List<number>(untracked(() => this.linesInView())), hasTime))
      return false;
    this.prepared.set(colors);

    return true;
  }

  private colorWith(colors: ViewColors | null): void {
    this.colored.set(colors);
    this.release();
    this.endColoring?.();
    this.endColoring = null;
  }

  // A document no frame has shown yet stays unseen, for a moment at most, so its colors come with its text rather than a frame or more after it.
  // The first such moment to end in a coloring scope ends those of all its views, so their texts show in the same frame.
  private awaitColors(): void {
    this.endColoring ??= this.pendingTasks.add();
    if (this.isHoldSpent)
      return;
    this.isHoldSpent = true;
    this.held.set(true);
    this.holdTimer = this.window.setTimeout(() => this.endHold(), Resources.coloringHoldMilliseconds);
  }

  // The last document's lines stay in view as a picture while the next one is unseen, so a switch never draws an empty view.
  private keepPicture(): void {
    this.isHoldSpent = false;
    if (!this.isSeen)
      return;
    this.isSeen = false;
    const scroller: HTMLDivElement = this.scroller().nativeElement;
    const picture: HTMLDivElement = scroller.ownerDocument.importNode(scroller, true);
    picture.classList.add(Resources.pictureClass);
    picture.inert = true;
    this.picture = picture;
    this.pictureTop = this.scrollTop();
    this.pictureLeft = this.scrollLeft();
  }

  private endHold(): void {
    if (Object.isNull(this.coloring))
      this.release();
    else
      this.coloring.release();
  }

  private release(): void {
    this.held.set(false);
    if (!Object.isNull(this.holdTimer))
      this.window.clearTimeout(this.holdTimer);
    this.holdTimer = null;
  }

  private onTokens(from: number, to: number): void {
    if (this.rows().some(t => [t.line, t.tail?.end.line ?? null].some(u => !Object.isNull(u) && u >= from && u < to)))
      this.refreshTokens();
  }

  private rowsOf(): readonly CodeRow[] {
    this.tokensVersion();
    const colors: ViewColors | null = this.colors();

    return new RowBuilder(this.document(), colors?.cache ?? null, this.decorations(), this.lineFolds(), this.wraps(), this.colored() !== colors, this.plan().lowered)
      .rowsOf(this.itemsInView());
  }

  private changeShapesOf(): readonly ChangeShape[] {
    const measure: TextMeasure | null = this.measure();
    if (Object.isNull(measure))
      return [];
    const shapes: ChangeShape[] = [];
    this.rows().forEach((row, index) => {
      for (const span of row.spans) {
        const left: number = measure.x(row.text, span.start);
        shapes.push(new ChangeShape(this.rowTop(this.firstRow() + index), left, measure.x(row.text, span.end) - left, span.background));
      }
    });

    return shapes;
  }

  private measureFont(probe: HTMLSpanElement, content: HTMLDivElement): void {
    if (probe.getBoundingClientRect().height > 0)
      this.measure.set(new TextMeasure(probe, content));
  }

  private measureWidth(scroller: HTMLDivElement): void {
    this.wide.set(scroller.scrollWidth > scroller.clientWidth);
  }

  private measureText(inset: number, width: number): void {
    const sizer: HTMLDivElement = this.sizer().nativeElement;
    const content: HTMLDivElement = this.content().nativeElement;
    const style: CSSStyleDeclaration = getComputedStyle(content);
    const inner: DOMRect = content.getBoundingClientRect();
    const outer: DOMRect = sizer.getBoundingClientRect();
    const start: number = (style.direction === Resources.rightToLeft ? outer.right - inner.right : inner.left - outer.left) + inset;
    sizer.style.setProperty(Resources.textStartProperty, `${start}px`);
    const end: number = Number.parseFloat(style.paddingInlineEnd);
    // A row keeps room after its text for the caret, and for the mark of a fold where lines may head one.
    const mark: number = this.markProbe()?.nativeElement.getBoundingClientRect().width ?? 0;
    const rest: number = Math.max(Required.value(this.measure()).spaceWidth, mark);
    this.markWidth.set(mark);
    this.textWidth.set(Math.max(0, Math.floor(width - start - end - rest)));
    this.ownRange.set(this.wrap() ? 0 : Math.max(0, start + this.longestLine() + end - width));
  }

  // A line's first and last span aren't always its ends, since the browser orders its text by the direction it reads in.
  private longestLine(): number {
    const lines: HTMLDivElement = this.lines().nativeElement;
    const text: Range = lines.ownerDocument.createRange();
    let longest: number = 0;
    for (const line of lines.children) {
      text.selectNodeContents(line);
      longest = Math.max(longest, text.getBoundingClientRect().width);
    }

    return longest;
  }

  // Leaves a scroll of the view's own in place, whose event is still to come.
  private followAgain(): void {
    if (!this.isMovedSideways(this.scroller().nativeElement))
      this.follow();
  }

  // Whether the view stands elsewhere than it was last known to, other than at the end of a range that shrank.
  private isMovedSideways(scroller: HTMLDivElement): boolean {
    const known: number = Math.abs(this.scrollLeft());
    const left: number = Math.abs(scroller.scrollLeft);

    return left > known || left < known && left < scroller.scrollWidth - scroller.clientWidth - Resources.scrollStepPixels;
  }

  private follow(): void {
    if (Object.isNull(this.followed))
      return;
    const scroller: HTMLDivElement = this.scroller().nativeElement;
    scroller.scrollLeft = this.followed;
    this.scrollLeft.set(scroller.scrollLeft);
    this.revealedLeft = null;
  }

  private measureViewport(scroller: HTMLDivElement): void {
    const padding: number = Number.parseFloat(getComputedStyle(this.sizer().nativeElement).paddingTop);
    this.blockInset = Number.isFinite(padding) ? padding : 0;
    this.viewportHeight.set(this.visibleHeight(scroller));
    this.viewportWidth.set(scroller.clientWidth);
  }

  private visibleHeight(scroller: HTMLDivElement): number {
    return Math.max(0, scroller.clientHeight - 2 * this.blockInset);
  }

  private barShapesOf(): readonly BarShape[] {
    const shapes: BarShape[] = [];
    this.rows().forEach((row, index) => {
      if (!Object.isNull(row.bar))
        shapes.push(new BarShape(this.rowTop(this.firstRow() + index), row.bar));
    });

    return shapes;
  }

  private selectionShapesOf(): readonly CodeShape[] {
    return this.rangeShapesOf(Array.from(this.selections(), t => CodeSearch.rangeOf(t)));
  }

  private findScopeShapesOf(): readonly CodeShape[] {
    this.version();
    const scope: SearchScope | null = this.findScope.current();

    return Object.isNull(scope) ? [] : this.rangeShapesOf(scope.ranges.toArray());
  }

  private rangeShapesOf(ranges: readonly TextRange[]): readonly CodeShape[] {
    const measure: TextMeasure | null = this.measure();
    if (Object.isNull(measure))
      return [];
    const document: TextDocument = this.document();
    const layout: RowLayout = this.layout();
    const lineHeight: number = measure.lineHeight;
    const shapes: CodeShape[] = [];
    for (let row: number = this.firstRow(); row < this.lastRow(); row++) {
      const item: LayoutRow = layout.rowAt(row);
      if (!Object.isNull(item.block))
        continue;
      const line: number = item.line;
      const full: string = document.lineText(line);
      const piece: RowPiece = this.pieceOf(item, full);
      const placed: PlacedTail | null = this.tailAt(row);
      const text: string = full.slice(piece.start, piece.end);
      for (const range of ranges.filter(t => t.start.line <= (placed?.tail.end.line ?? line) && t.end.line >= line)) {
        const held: PlacedTail | null = placed?.isIn(range) === true ? placed : null;
        const isBelow: boolean = range.start.line > line;
        if (Object.isNull(held) && (piece.isBlank || isBelow))
          continue;
        const start: number = isBelow ? full.length : line === range.start.line ? range.start.column : 0;
        const end: number = line === range.end.line ? range.end.column : full.length;
        const breaks: boolean = piece.isLast && line !== range.end.line;
        if (start > piece.end || end < piece.start)
          continue;
        const left: number = measure.x(text, Math.max(0, start - piece.start));
        const right: number = Object.isNull(held) ? measure.x(text, Math.min(text.length, end - piece.start)) + (breaks ? measure.spaceWidth : 0)
          : held.x(held.tail.end.column, measure) + (range.end.line > held.tail.end.line ? measure.spaceWidth : 0);
        if (right > left)
          shapes.push(new CodeShape(this.rowTop(row), left, right - left, lineHeight));
      }
    }

    return shapes;
  }

  private caretShapesOf(): readonly CodeShape[] {
    const shapes: CodeShape[] = [];
    for (const selection of this.selections())
      if (this.isShown(this.rowOf(selection.head)))
        shapes.push(this.caretOf(selection));

    return shapes;
  }

  private tailsOf(): FoldTails | null {
    const wraps: LineWraps | null = this.wraps();
    const measure: TextMeasure | null = this.measure();

    return Object.isNull(wraps) || Object.isNull(measure) || !this.tailed() ? null : new FoldTails(this.document(), wraps, measure, this.markWidth(), this.rowRoom());
  }

  private lineFoldsOf(): ReadonlyMap<number, CodeFold> {
    const shown: Map<number, CodeFold> = new Map<number, CodeFold>();
    const lineCount: number = this.lineCount();
    for (const fold of this.folds())
      if ((fold.headed || !fold.collapsed) && fold.lineCount > 0 && fold.startLine < lineCount && shown.get(fold.toggleLine)?.collapsed !== true)
        shown.set(fold.toggleLine, fold);

    return shown;
  }

  private caretOf(selection: TextSelection): CodeShape {
    const measure: TextMeasure | null = this.measure();
    const head: TextPosition = this.standOf(selection.head);
    const text: string = this.document().lineText(head.line);
    const start: number = this.pieceHolding(head, text).start;
    const left: number = Object.isNull(measure) ? 0 : measure.x(text.slice(start), head.column - start);

    return new CodeShape(this.rowTop(this.rowOf(head)), left, 0, this.lineHeight());
  }

  private static isText(data: DataTransfer): boolean {
    return !data.types.includes(Resources.files) && data.types.includes(Resources.plainText);
  }
}
