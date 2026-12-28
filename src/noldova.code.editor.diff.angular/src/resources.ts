/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { List } from "@noldova/context.collections";

export class Resources {
  public static readonly empty: string = "";
  public static readonly keyDown: "keydown" = "keydown";
  public static readonly nextChangeKey: string = "alt+down";
  public static readonly previousChangeKey: string = "alt+up";
  public static readonly nextChangeCommand: string = "diffEditor.nextChange";
  public static readonly previousChangeCommand: string = "diffEditor.previousChange";
  public static readonly contextLinesSetting: string = "diff.contextLines";
  public static readonly minimumHiddenLinesSetting: string = "diff.minimumHiddenLines";
  public static readonly characterDiffLimitSetting: string = "diff.characterDiffLimit";
  public static readonly inlineBreakpointSetting: string = "diff.inlineBreakpoint";
  public static readonly showWhitespaceChangesSetting: string = "diff.showWhitespaceChanges";
  public static readonly hostClass: string = "nol-diff-editor";
  public static readonly inlineClass: string = "nol-diff-editor-inline";
  public static readonly inlineClassBinding: string = `[class.${Resources.inlineClass}]`;
  public static readonly transparentClass: string = "nol-diff-editor-transparent";
  public static readonly transparentClassBinding: string = `[class.${Resources.transparentClass}]`;
  public static readonly paneClass: string = "nol-diff-editor-pane";
  public static readonly statusClass: string = "nol-diff-editor-status";
  public static readonly diffContribution: string = "noldova.code.editor.diff.angular";
  public static readonly navigatorFeature: string = "diffNavigator";
  public static readonly inDiffEditorCondition: string = "inDiffEditor";
  public static readonly inDiffEditorDescription: string = "The focus is in a diff view.";
  public static readonly workerError: "error" = "error";
  public static readonly workerStartToken: string = "noldova.code.editor.diff.angular.workerStart";
  public static readonly workerFailedWarning: string = "The diff worker failed, so diffs run on the page from now on and can hold it on large files. "
    + "Give the app its own diff worker with DiffWorker.provide, as @noldova/code.editor.diff.angular's README says.";
  public static readonly workerMissingWarning: string = "No diff worker was provided, so diffs run on the page and can hold it on large files. "
    + "Give the app its own diff worker with DiffWorker.provide, as @noldova/code.editor.diff.angular's README says.";
  public static readonly contextLinesDescription: string = "The unchanged lines a diff view keeps next to each change.";
  public static readonly minimumHiddenLinesDescription: string = "The fewest unchanged lines a diff view folds away.";
  public static readonly characterDiffLimitDescription: string = "The most characters on both sides of a change that a diff compares word by word.";
  public static readonly inlineBreakpointDescription: string = "The width in rem below which a diff view in the automatic layout shows the change inline.";
  public static readonly showWhitespaceChangesDescription: string = "Whether a diff view shows changes of whitespace at the start or the end of a line.";
  public static readonly defaultContextLines: number = 3;
  public static readonly defaultMinimumHiddenLines: number = 3;
  public static readonly defaultCharacterDiffLimit: number = 20000;
  public static readonly defaultInlineBreakpoint: number = 50;
  public static readonly highlightAheadLines: number = 1_000;
  public static readonly contextLinesMinimum: number = 0;
  public static readonly minimumHiddenLinesMinimum: number = 1;
  public static readonly characterDiffLimitMinimum: number = 0;
  public static readonly inlineBreakpointMinimum: number = 0;
  public static readonly addedSign: string = "+";
  public static readonly removedSign: string = "-";
  public static readonly addedColor: string = "var(--nol-added)";
  public static readonly removedColor: string = "var(--nol-removed)";
  public static readonly addedNumber: string = "var(--nol-added-number, var(--nol-added))";
  public static readonly addedEdge: string = "var(--nol-status-ok)";
  public static readonly removedEdge: string = "var(--nol-status-failed)";
  public static readonly addedBackground: string = "var(--nol-added-background)";
  public static readonly removedBackground: string = "var(--nol-removed-background)";
  public static readonly addedCurrent: string = "var(--nol-added-current, color-mix(in srgb, var(--nol-status-ok) 22%, transparent))";
  public static readonly removedCurrent: string = "var(--nol-removed-current, color-mix(in srgb, var(--nol-status-failed) 22%, transparent))";
  public static readonly addedChange: string = "var(--nol-added-change)";
  public static readonly removedChange: string = "var(--nol-removed-change)";
  public static readonly addedChangeCurrent: string = "light-dark(color-mix(in srgb, var(--nol-added) 32%, var(--nol-code)), var(--nol-added-change))";
  public static readonly removedChangeCurrent: string = "light-dark(color-mix(in srgb, var(--nol-removed) 32%, var(--nol-code)), var(--nol-removed-change))";
  public static readonly noChanges: string = "No changes";
  public static readonly whitespaceOnlyNote: string = "Only whitespace at the start or end of lines changed.";
  public static readonly removedPrefix: string = "−";
  public static readonly addedPrefix: string = "+";
  public static readonly editableNote: string = "editable";
  public static readonly showWord: string = "Show";
  public static readonly unchangedWord: string = "unchanged";
  public static readonly oneLine: string = "line";
  public static readonly manyLines: string = "lines";
  public static readonly partSeparator: string = ", ";
  public static readonly wordSeparator: string = " ";
  public static readonly changeWord: string = "Change";
  public static readonly ofWord: string = "of";
  public static readonly removedWord: string = "removed";
  public static readonly addedWord: string = "added";
  public static readonly eventParameter: string = "event";
  public static readonly levelPixels: number = 1;

  public static formatForeignBar(id: string): string {
    return `The diff view didn't draw the bar "${id}", so it can't name the change it belongs to.`;
  }

  public static formatChange(position: number, count: number, removed: number, added: number): string {
    const parts: List<string> = new List<string>();
    if (removed > 0)
      parts.add(Resources.words(String(removed), Resources.linesWord(removed), Resources.removedWord));
    if (added > 0)
      parts.add(removed > 0 ? Resources.words(String(added), Resources.addedWord) : Resources.words(String(added), Resources.linesWord(added), Resources.addedWord));

    return [Resources.words(Resources.changeWord, String(position), Resources.ofWord, String(count)), ...parts.toArray()].join(Resources.partSeparator);
  }

  public static formatShowUnchanged(count: number): string {
    return Resources.words(Resources.showWord, String(count), Resources.unchangedWord, Resources.linesWord(count));
  }

  private static words(...parts: string[]): string {
    return parts.join(Resources.wordSeparator);
  }

  private static linesWord(count: number): string {
    return count === 1 ? Resources.oneLine : Resources.manyLines;
  }
}
