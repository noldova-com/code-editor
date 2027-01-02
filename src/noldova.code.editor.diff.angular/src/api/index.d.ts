/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { EnvironmentProviders, InputSignal, OutputEmitterRef, Signal } from "@angular/core";
import type { ConditionKey, EditorFeature, EditorRegistries, IBackgroundRunner, ICommand, IEditorContribution, ILanguageDefinition, Setting, UndoHistory } from "@noldova/code.editor";
import type { CodeBarAction, CodeGutterAction, CodeTextStrength, WorkerRunner } from "@noldova/code.editor.angular";
import type { DiffSide, DocumentDiff, LineChange } from "@noldova/code.editor.diff";
import type { IReadOnlyList } from "@noldova/context.collections";

/**
 * Names how {@link DiffEditorComponent} lays out its two texts.
 */
export declare enum DiffLayout {
  /**
   * Side by side while the view is at least as wide as the
   * {@link DiffEditorSettings.inlineBreakpoint} setting, inline while it is
   * narrower.
   */
  Automatic = "Automatic",
  /**
   * Two code views, the original on the left and the modified on the right,
   * whose scrolling is locked by their unchanged regions.
   */
  SideBySide = "SideBySide",
  /**
   * One code view of the modified text, with the removed lines as read-only
   * blocks between its lines and both texts' line numbers in the gutter.
   */
  Inline = "Inline"
}

/**
 * The diff view's settings, declared in its registries: how much unchanged
 * text stays in view, how far the words of a change are compared, and
 * where the automatic layout turns inline.
 *
 * @example
 * ```ts
 * import { inject } from "@angular/core";
 * import { CodeEditorRegistries } from "@noldova/code.editor.angular";
 * import { DiffEditorSettings } from "@noldova/code.editor.diff.angular";
 *
 * inject(CodeEditorRegistries).registries.settings.setUserValues({ [DiffEditorSettings.contextLines.id]: 5 });
 * ```
 */
export declare class DiffEditorSettings {
  /**
   * `diff.contextLines`, 3: the unchanged lines kept in view next to each
   * change, 0 or more.
   */
  static readonly contextLines: Setting<number>;
  /**
   * `diff.minimumHiddenLines`, 3: the fewest unchanged lines a fold hides,
   * 1 or more.
   */
  static readonly minimumHiddenLines: Setting<number>;
  /**
   * `diff.characterDiffLimit`, 20,000: the most characters of a change, both
   * sides together, compared by word.
   */
  static readonly characterDiffLimit: Setting<number>;
  /**
   * `diff.inlineBreakpoint`, 50: the width, in rem, below which the automatic
   * layout is inline.
   */
  static readonly inlineBreakpoint: Setting<number>;
  /**
   * `diff.showWhitespaceChanges`, false: whether whitespace at the start or
   * the end of a line counts as a change.
   */
  static readonly showWhitespaceChanges: Setting<boolean>;
  /**
   * Every diff view setting.
   */
  static readonly all: IReadOnlyList<Setting<number> | Setting<boolean>>;
}

/**
 * What the diff view's commands move between changes with.
 *
 * @example
 * ```ts
 * import type { IDiffNavigator } from "@noldova/code.editor.diff.angular";
 *
 * declare const navigator: IDiffNavigator;
 * navigator.nextChange();
 * ```
 */
export interface IDiffNavigator {
  /**
   * Moves to the next change.
   *
   * @returns Whether there was a change to move to.
   */
  nextChange(): boolean;

  /**
   * Moves to the previous change.
   *
   * @returns Whether there was a change to move to.
   */
  previousChange(): boolean;
}

/**
 * A bar the diff view draws at a change, on one side, with its note and its
 * own actions, such as a host's actions for that change.
 *
 * @example
 * ```ts
 * import { CodeBarAction } from "@noldova/code.editor.angular";
 * import { DiffSide } from "@noldova/code.editor.diff";
 * import { DiffBar } from "@noldova/code.editor.diff.angular";
 * import { List } from "@noldova/context.collections";
 *
 * const bar = new DiffBar(DiffSide.Modified, "Change", null, new List([new CodeBarAction("keep", "Keep")]));
 * ```
 */
export declare class DiffBar {
  /**
   * The side the bar is drawn on; the inline layout draws every bar above
   * the change.
   */
  readonly side: DiffSide;

  /**
   * The text at the bar's start.
   */
  readonly note: string;

  /**
   * The kit icon's name before the note, or null for none.
   */
  readonly icon: string | null;

  /**
   * The bar's buttons, in order.
   */
  readonly actions: IReadOnlyList<CodeBarAction>;

  /**
   * The bar's background, or null for the code view's bar background.
   */
  readonly background: string | null;

  /**
   * The bar's text color, or null for the code view's bar color.
   */
  readonly color: string | null;

  /**
   * Creates a bar.
   *
   * @param side The side the bar is drawn on.
   * @param note The text at the bar's start.
   * @param icon The kit icon's name before the note, or null for none.
   * @param actions The bar's buttons, in order.
   * @param background The bar's background, or null, when not given, for
   * the code view's bar background.
   * @param color The bar's text color, or null, when not given, for the code
   * view's bar color.
   */
  constructor(side: DiffSide, note: string, icon: string | null, actions: IReadOnlyList<CodeBarAction>, background?: string | null, color?: string | null);
}

/**
 * An action on a change, shown as an icon button in the diff view's action
 * strip on the change's first row, such as Stage or Revert; its label is its
 * accessible name and its tooltip.
 *
 * @example
 * ```ts
 * import { DiffAction } from "@noldova/code.editor.diff.angular";
 *
 * const stage = new DiffAction("stage", "add", "Stage change");
 * ```
 */
export declare class DiffAction extends CodeGutterAction {
}

/**
 * Gives the diff view the actions of each change; the view asks again each
 * time it draws the change's first row.
 *
 * @example
 * ```ts
 * import type { LineChange } from "@noldova/code.editor.diff";
 * import { List, type IReadOnlyList } from "@noldova/context.collections";
 * import { DiffAction, type IDiffActions } from "@noldova/code.editor.diff.angular";
 *
 * const actions: IDiffActions = {
 *   actionsOf: (change: LineChange): IReadOnlyList<DiffAction> => new List([new DiffAction("stage", "add", "Stage change")])
 * };
 * ```
 */
export interface IDiffActions {
  /**
   * The actions of a change, in the order the strip shows them.
   *
   * @param change The change.
   * @returns The change's actions, none for a change without a button.
   */
  actionsOf(change: LineChange): IReadOnlyList<DiffAction>;
}

/**
 * A click on an action in the diff view's action strip, which the view
 * emits as {@link DiffEditorComponent.action}.
 */
export declare class DiffActionEvent {
  /**
   * The change whose action was clicked.
   */
  readonly change: LineChange;

  /**
   * The action, the same object {@link IDiffActions.actionsOf} gave.
   */
  readonly action: DiffAction;

  /**
   * Creates the event.
   *
   * @param change The change whose action was clicked.
   * @param action The action.
   */
  constructor(change: LineChange, action: DiffAction);
}

/**
 * Gives the diff view the bars of each change; the view asks again each time
 * the diff changes.
 *
 * @example
 * ```ts
 * import { CodeBarAction } from "@noldova/code.editor.angular";
 * import { DiffSide, type LineChange } from "@noldova/code.editor.diff";
 * import { DiffBar, type IDiffBars } from "@noldova/code.editor.diff.angular";
 * import { type IReadOnlyList, List } from "@noldova/context.collections";
 *
 * const bars: IDiffBars = {
 *   barsOf: (change: LineChange): IReadOnlyList<DiffBar> => new List([new DiffBar(DiffSide.Modified, `Change ${change.index + 1}`, null,
 *     new List([new CodeBarAction("keep", "Keep")]))])
 * };
 * ```
 */
export interface IDiffBars {
  /**
   * The bars of a change, in the order the view draws them.
   *
   * @param change The change.
   * @returns The change's bars, none for a change without a bar.
   */
  barsOf(change: LineChange): IReadOnlyList<DiffBar>;
}

/**
 * A click on a {@link DiffBar}'s action, which the diff view emits as
 * {@link DiffEditorComponent.barAction}.
 *
 * @example
 * ```ts
 * import type { DiffBarActionEvent } from "@noldova/code.editor.diff.angular";
 *
 * declare const event: DiffBarActionEvent;
 * console.log(event.action.id, event.change.index);
 * ```
 */
export declare class DiffBarActionEvent {
  /**
   * The change the bar is at, as the diff had it when the bar was drawn.
   */
  readonly change: LineChange;

  /**
   * The bar the host gave.
   */
  readonly bar: DiffBar;

  /**
   * The action clicked.
   */
  readonly action: CodeBarAction;

  /**
   * Creates the event.
   *
   * @param change The change the bar is at.
   * @param bar The bar.
   * @param action The action clicked.
   */
  constructor(change: LineChange, bar: DiffBar, action: CodeBarAction);
}

/**
 * The diff view's feature and condition, which its commands and key
 * bindings use.
 */
export declare class DiffEditorFeatures {
  /**
   * The diff view a command moves between changes in.
   */
  static readonly navigator: EditorFeature<IDiffNavigator>;
  /**
   * `inDiffEditor`: true while a key goes to a diff view.
   */
  static readonly inDiffEditor: ConditionKey<boolean>;
}

/**
 * The diff view's CSS classes, each the bare class, which a host or a test
 * builds its selectors from.
 *
 * @example
 * ```ts
 * import { DiffEditorClasses } from "@noldova/code.editor.diff.angular";
 *
 * document.querySelectorAll(`.${DiffEditorClasses.pane}`);
 * ```
 */
export declare class DiffEditorClasses {
  /**
   * `nol-diff-editor`: the diff view's host.
   */
  static readonly host: string;
  /**
   * `nol-diff-editor-inline`: added to the host while it shows the change inline.
   */
  static readonly inline: string;
  /**
   * `nol-diff-editor-pane`: a side's code view, or the one inline.
   */
  static readonly pane: string;
  /**
   * `nol-diff-editor-status`: the status that names the change the caret moved to.
   */
  static readonly status: string;
}

/**
 * The diff view's commands, which move its caret to the next or the previous
 * change.
 *
 * @remarks
 * A command returns false outside a diff view, so its key goes on.
 *
 * @example
 * ```ts
 * import { DiffEditorCommands } from "@noldova/code.editor.diff.angular";
 *
 * DiffEditorCommands.nextChange.id; // "diffEditor.nextChange"
 * ```
 */
export declare class DiffEditorCommands {
  /**
   * `diffEditor.nextChange`: moves to the next change, after the last one to the first.
   */
  static readonly nextChange: ICommand;
  /**
   * `diffEditor.previousChange`: moves to the previous change, before the first one to the last.
   */
  static readonly previousChange: ICommand;
  /**
   * Both commands, the next change's first.
   */
  static readonly all: IReadOnlyList<ICommand>;
}

/**
 * The diff view's contribution: the {@link DiffEditorCommands}, on Alt with
 * Down and Up when `inDiffEditor`, the condition and the
 * {@link DiffEditorSettings}.
 *
 * @remarks
 * A command returns false outside a diff view, so its key goes on.
 *
 * @example
 * ```ts
 * import { EditorRegistries } from "@noldova/code.editor";
 * import { DiffEditorContribution } from "@noldova/code.editor.diff.angular";
 *
 * new EditorRegistries().add(new DiffEditorContribution());
 * ```
 */
export declare class DiffEditorContribution implements IEditorContribution {
  /**
   * `"noldova.code.editor.diff.angular"`.
   */
  readonly id: string;

  /**
   * Registers the diff view's entries.
   *
   * @param registries The set to register them in.
   * @example
   * ```ts
   * import { EditorRegistries } from "@noldova/code.editor";
   * import { DiffEditorContribution } from "@noldova/code.editor.diff.angular";
   *
   * new DiffEditorContribution().contribute(new EditorRegistries());
   * ```
   */
  contribute(registries: EditorRegistries): void;
}

/**
 * The registries every {@link DiffEditorComponent} adds its own on top of:
 * the app's `CodeEditorRegistries` with the diff model's `DiffContribution`
 * and the {@link DiffEditorContribution}.
 *
 * @remarks
 * A host sets the diff view's settings and keys in `CodeEditorRegistries`,
 * which these follow.
 *
 * @example
 * ```ts
 * import { inject } from "@angular/core";
 * import { DiffEditorRegistries } from "@noldova/code.editor.diff.angular";
 *
 * inject(DiffEditorRegistries).registries.commands.find("diffEditor.nextChange");
 * ```
 */
export declare class DiffEditorRegistries {
  /**
   * The registries.
   */
  readonly registries: EditorRegistries;

  /**
   * Creates the set over the app's `CodeEditorRegistries`; Angular creates it
   * once per app.
   *
   * @example
   * ```ts
   * import { inject } from "@angular/core";
   * import { DiffEditorRegistries } from "@noldova/code.editor.diff.angular";
   *
   * const registries = inject(DiffEditorRegistries);
   * ```
   */
  constructor();
}

/**
 * The runner a diff runs its line diff on in the browser: one worker for the
 * app, supplied with {@link DiffWorker.provide}, that serves the default
 * algorithm's line diff job off the page. Without one, large diffs can pause
 * the page.
 *
 * @remarks
 * An app's build bundles a worker only from the app's own source, never from
 * a package, so the app keeps a worker file whose only work is
 * `DiffWorkerHost.serve(self)` from `@noldova/code.editor.diff`, and starts it
 * through {@link DiffWorker.provide} with
 * `new Worker(new URL(...), { type: "module" })` in its own source. Its
 * build sets `webWorkerTsConfig` so that file is bundled as a worker.
 * {@link DiffWorker.runner} is then a runner on that worker, ended when the
 * app is destroyed; give it to every `DocumentDiff`.
 *
 * When no worker is provided, `runner` runs the diff a slice at a time on the
 * page, and the console says so once; when the worker emits an `error`
 * event, as when its file isn't found, the console says so once and the diff
 * runs on the page from then on. An exception from the function that starts the
 * worker propagates to the caller. A diff on the page holds it for the
 * algorithm's whole call, which on a large file is long. On the server, as
 * when a page is prerendered, no worker starts and nothing is said. A host's
 * own algorithm needs a worker of its own that serves its job; this worker
 * runs it on the page instead.
 *
 * @example
 * ```ts
 * // src/app/diff.worker.ts
 * import { DiffWorkerHost } from "@noldova/code.editor.diff";
 *
 * DiffWorkerHost.serve(self);
 * ```
 *
 * ```ts
 * // src/app/app.config.ts
 * import type { ApplicationConfig } from "@angular/core";
 * import { DiffWorker } from "@noldova/code.editor.diff.angular";
 *
 * export const appConfig: ApplicationConfig = {
 *   providers: [DiffWorker.provide(() => new Worker(new URL("./diff.worker", import.meta.url), { type: "module" }))]
 * };
 * ```
 *
 * ```ts
 * import { Component, inject } from "@angular/core";
 * import { TextDocument } from "@noldova/code.editor";
 * import { DocumentDiff } from "@noldova/code.editor.diff";
 * import { DiffEditorComponent, DiffWorker } from "@noldova/code.editor.diff.angular";
 *
 * @Component({
 *   selector: "app-changes",
 *   imports: [DiffEditorComponent],
 *   template: "<noldova-diff-editor [diff]=\"diff\" />"
 * })
 * export class ChangesComponent {
 *   protected readonly diff: DocumentDiff = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText("b"), undefined, inject(DiffWorker).runner);
 * }
 * ```
 */
export declare class DiffWorker {
  /**
   * The app's diff runner: a worker runner on the provided worker in the
   * browser, or a sliced runner on the page when none is provided or on the
   * server.
   */
  readonly runner: IBackgroundRunner;

  /**
   * Creates the app's diff runner, starting the provided worker once in the
   * browser; Angular creates it once per app and disposes of the worker with
   * the app.
   *
   * @example
   * ```ts
   * import { inject } from "@angular/core";
   * import { DiffWorker } from "@noldova/code.editor.diff.angular";
   *
   * const runner = inject(DiffWorker).runner;
   * ```
   */
  constructor();

  /**
   * Gives the app its diff worker.
   *
   * @param start Starts the app's worker, whose file calls
   * `DiffWorkerHost.serve(self)`; called once, when {@link DiffWorker.runner}
   * is first needed in the browser. An exception it throws propagates to the
   * caller that needed the runner.
   * @returns The providers to add to the app's configuration.
   * @example
   * ```ts
   * import { DiffWorker } from "@noldova/code.editor.diff.angular";
   *
   * const providers = [DiffWorker.provide(() => new Worker(new URL("./diff.worker", import.meta.url), { type: "module" }))];
   * ```
   */
  static provide(start: () => Worker): EnvironmentProviders;

  /**
   * Starts a worker running the package's own `diff.worker.ts`, which works
   * only where that source is built, as in this package's tests; an app's
   * build doesn't bundle it, so an app uses {@link DiffWorker.provide} and
   * {@link DiffWorker.runner} instead. When the worker emits an `error`
   * event, the console says so once and the runner runs the diff on the page;
   * an exception from starting it propagates to the caller.
   *
   * @returns The runner; dispose it to end its worker.
   * @example
   * ```ts
   * import { DiffWorker } from "@noldova/code.editor.diff.angular";
   *
   * using runner = DiffWorker.create();
   * ```
   */
  static create(): WorkerRunner;
}

/**
 * What a diff view shows, as {@link DiffEditorComponent.place} tells it: the line at each side's top, the unchanged regions a person expanded and the line ranges of the changes.
 * It holds no pixels and none of the text, so another font size, width or wrap shows the same line at the top; an app keeps it as it is and gives it back unread.
 */
export declare class DiffPlace {
  private constructor();
}

/**
 * The `noldova-diff-editor` component: the diff view, which compares an
 * original and a modified text, side by side or inline, with the modified
 * side editable unless it is read-only, and the original when asked.
 *
 * @remarks
 * It draws on its code views through their decorations. Unchanged regions
 * collapse to a fold row with a toggle that expands them, an expanded region
 * keeps a toggle on its first line that collapses it again, and Alt with
 * Down or Up, like {@link DiffEditorComponent.nextChange} and
 * {@link DiffEditorComponent.previousChange}, moves the caret between
 * changes, naming each one for screen readers. Its settings and keys come
 * from {@link DiffEditorRegistries}: a key the focused code view doesn't
 * handle goes to the diff view's key bindings.
 */
export declare class DiffEditorComponent implements IDiffNavigator {
  /**
   * The diff of the two documents, which the view follows through every
   * edit; required.
   */
  readonly diff: InputSignal<DocumentDiff>;

  /**
   * The modified document's undo history; required.
   */
  readonly history: InputSignal<UndoHistory>;

  /**
   * The original document's undo history, or null, when not bound, for one
   * of the view's own.
   */
  readonly originalHistory: InputSignal<UndoHistory | null>;

  /**
   * The language that colors both texts: its id in the app's code editor
   * registries, its definition, or null, when not bound, for plain text; the
   * texts show plain until the language's tokenizer is ready.
   */
  readonly language: InputSignal<string | ILanguageDefinition | null>;

  /**
   * Emits the chords of a key sequence the view or one of its panes waits to
   * complete, as the platform shows them, and null once it completes or
   * drops; the panes and the view's own keys share one dispatcher.
   */
  readonly keySequencePending: OutputEmitterRef<string | null>;

  /**
   * How the view lays out the two texts; {@link DiffLayout.Automatic} when
   * not bound.
   */
  readonly layout: InputSignal<DiffLayout>;

  /**
   * The original side's accessible name; required.
   */
  readonly originalLabel: InputSignal<string>;

  /**
   * The modified side's accessible name; required.
   */
  readonly modifiedLabel: InputSignal<string>;

  /**
   * Whether the modified side refuses edits too; false when not bound.
   */
  readonly readOnly: InputSignal<boolean>;

  /**
   * Whether the original side refuses edits; true when not bound.
   */
  readonly originalReadOnly: InputSignal<boolean>;

  /**
   * The bars of each change, or null, when not bound, for none: side by
   * side, each bar is drawn above its change's first line on its side, and
   * the other side gets a blank row so the two stay aligned; inline, every
   * bar is drawn above the change.
   */
  readonly bars: InputSignal<IDiffBars | null>;

  /**
   * Emits a click on an action of a bar from {@link bars}, with its change.
   */
  readonly barAction: OutputEmitterRef<DiffBarActionEvent>;

  /**
   * The actions of each change, or null, when not bound, for none. With
   * them, an action strip 3.25rem wide starts the modified side's gutter, and
   * the inline view's, showing each change's actions as icon buttons on its
   * first row: always for the current change, and for the others while the
   * pointer is on the row or a button has the focus. A change with no lines
   * on that side shows them on its first blank row.
   */
  readonly actions: InputSignal<IDiffActions | null>;

  /**
   * Emits a click on an action from {@link actions}, with its change.
   */
  readonly action: OutputEmitterRef<DiffActionEvent>;

  /**
   * Whether a header over each side names it by its label, with its removed
   * or added line count and "editable" where it takes edits; inline, one
   * header names the modified side with both counts. While no line changed,
   * the headers show no counts; as soon as one did, they show every count, a
   * zero too. False when not bound.
   */
  readonly headers: InputSignal<boolean>;

  /**
   * Whether the view, its headers and both sides paint no background, so what lies behind them shows, as for a comparison that fills a whole view of an app;
   * false when not bound, and then they paint `--nol-code`. The colors of the changes stay.
   */
  readonly transparent: InputSignal<boolean>;

  /**
   * Whether long lines wrap at each side's width instead of scrolling sideways; false when not bound.
   * Side by side, each pair of lines takes the rows of its taller side, so the two sides stay level.
   */
  readonly wrap: InputSignal<boolean>;

  /**
   * How strong both sides' code and line numbers are drawn on macOS, changed at once; {@link CodeTextStrength.Thin} when not bound. Windows and Linux ignore it.
   */
  readonly textStrength: InputSignal<CodeTextStrength>;

  /**
   * The place the view opens at, as {@link place} told it in an earlier view of the same two texts.
   * With null, or when not bound, a new view opens at the start, and one that already shows another diff stays where it is.
   * It is read once, when {@link diff} is given, and the first frame shows it already, with the changes the place holds until the texts are compared.
   * Those can come from older texts, so an app applies a change, such as to stage or revert it, only once the diff's `pending` is false.
   * A place that no longer fits the texts, since the numbers of lines differ or an expanded region is gone, is left out, and the view goes to the start with no region expanded.
   */
  readonly startPlace: InputSignal<DiffPlace | null>;

  /**
   * The number of changes, for a "Change n of m" an app shows.
   */
  readonly changeCount: Signal<number>;

  /**
   * The index, from 0, of the change holding the caret, the current change,
   * or null when the caret is in no change. The current change's lines take
   * the stronger `--nol-added-current` and `--nol-removed-current` tints, and
   * its actions show without the pointer.
   */
  readonly currentIndex: Signal<number | null>;

  /**
   * Whether the view shows the two texts inline now. It is false for a diff
   * whose `missingSide` names a side: the view then shows only the other
   * side, in any layout, as one pane with that side's own line numbers, every
   * line of its one change marked in the gutter and drawn with no background,
   * no row from the missing side, the action strip where {@link actions} gives actions, and one header and
   * announcement with that side's count only, and the header with no count
   * while that side is empty too.
   */
  readonly inline: Signal<boolean>;

  /**
   * Creates the view, which Angular does for each `noldova-diff-editor`
   * element.
   *
   * @example
   * ```ts
   * import { Component, inject } from "@angular/core";
   * import { TextDocument, UndoHistory } from "@noldova/code.editor";
   * import { DocumentDiff } from "@noldova/code.editor.diff";
   * import { DiffEditorComponent, DiffWorker } from "@noldova/code.editor.diff.angular";
   *
   * @Component({
   *   selector: "app-changes",
   *   imports: [DiffEditorComponent],
   *   template: "<noldova-diff-editor [diff]=\"diff\" [history]=\"history\" originalLabel=\"main\" modifiedLabel=\"Working tree\" />"
   * })
   * export class ChangesComponent {
   *   protected readonly diff: DocumentDiff = new DocumentDiff(TextDocument.fromText("a"), TextDocument.fromText("b"), undefined, inject(DiffWorker).runner);
   *   protected readonly history: UndoHistory = new UndoHistory(this.diff.modified);
   * }
   * ```
   */
  constructor();

  /**
   * Moves the caret of the focused side, or of the modified side, to the
   * next change, wrapping at the end, and names it for screen readers.
   *
   * @returns Whether there was a change to move to.
   * @example
   * ```ts
   * import type { DiffEditorComponent } from "@noldova/code.editor.diff.angular";
   *
   * declare const view: DiffEditorComponent;
   * view.nextChange();
   * ```
   */
  nextChange(): boolean;

  /**
   * Moves the caret of the focused side, or of the modified side, to the
   * previous change, wrapping at the start, and names it for screen readers.
   *
   * @returns Whether there was a change to move to.
   * @example
   * ```ts
   * import type { DiffEditorComponent } from "@noldova/code.editor.diff.angular";
   *
   * declare const view: DiffEditorComponent;
   * view.previousChange();
   * ```
   */
  previousChange(): boolean;

  /**
   * Tells what the view shows: the text at each side's top and the unchanged regions a person expanded, to open a later view there with {@link startPlace}.
   * Call it while the view is drawn, such as before another diff takes its place.
   *
   * @returns The place, or null while the view shows its start with no region expanded.
   * @example
   * ```ts
   * import type { DiffEditorComponent, DiffPlace } from "@noldova/code.editor.diff.angular";
   *
   * const places: Map<string, DiffPlace | null> = new Map<string, DiffPlace | null>();
   *
   * function leave(file: string, view: DiffEditorComponent): void {
   *   places.set(file, view.place());
   * }
   * ```
   */
  place(): DiffPlace | null;
}
