/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type LineSegment, TokenStyles, type TokenTypeRegistry } from "@noldova/code.editor";
import type { IReadOnlyList } from "@noldova/context.collections";

import type { CodeRowKind } from "./app/enums/code-row-kind.ts";

export class Resources {
  public static readonly empty: string = "";
  public static readonly space: string = " ";
  public static readonly tab: string = "\t";
  public static readonly lineFeed: string = "\n";
  public static readonly narrowLetter: string = "i";
  public static readonly wideLetter: string = "W";
  public static readonly measureTolerance: number = 0.01;
  public static readonly cellTextPattern: RegExp = /^[\x20-\x7e]*$/u;
  public static readonly letterTextPattern: RegExp =
    /^[\t\x20-\x7e\xa0-\u02ff\u0370-\u0482\u048a-\u052f\u2010-\u2027\u2190-\u25ff\u3000-\u3029\u3030-\u3098\u309b-\u30ff\u3400-\u9fff\uac00-\ud7a3\uff00-\uffef]*$/u;
  public static readonly breakAfterPattern: RegExp = /\s/u;
  public static readonly wordPattern: RegExp = /^\s*[\p{L}\p{M}\p{N}_]*\s*$/u;
  public static readonly digitGroups: string = "en-US";
  public static readonly lowSurrogatePattern: RegExp = /[\udc00-\udfff]/;
  public static readonly breakReachCells: number = 4;
  public static readonly viewFeature: string = "view";
  public static readonly viewContribution: string = "noldova.code.editor.angular";
  public static readonly findVisibleDescription: string = "The find panel is open.";
  public static readonly canvasContext: "2d" = "2d";
  public static readonly plainText: string = "text/plain";
  public static readonly files: string = "Files";
  public static readonly copyEffect: "copy" = "copy";
  public static readonly noEffect: "none" = "none";
  public static readonly mouseMove: "mousemove" = "mousemove";
  public static readonly mouseUp: "mouseup" = "mouseup";
  public static readonly message: "message" = "message";
  public static readonly error: "error" = "error";
  public static readonly runnerDisposed: string = "the runner was disposed";
  public static readonly finalPeriodPattern: RegExp = /\.$/u;
  public static readonly inputInsertText: string = "insertText";
  public static readonly inputInsertReplacementText: string = "insertReplacementText";
  public static readonly inputInsertLineBreak: string = "insertLineBreak";
  public static readonly inputInsertParagraph: string = "insertParagraph";
  public static readonly inputContextLines: number = 3;
  public static readonly forward: "forward" = "forward";
  public static readonly backward: "backward" = "backward";
  public static readonly marginLines: number = 10;
  public static readonly textOnlyDrawnLines: number = 2000;
  public static readonly tabStopIndex: number = 0;
  public static readonly focusableIndex: number = -1;
  public static readonly finalLineBreaks: readonly string[] = ["\r\n", "\n", "\r"];
  public static readonly maxScrollHeight: number = 30_000_000;
  public static readonly scrollStepPixels: number = 2;
  public static readonly wordClicks: number = 2;
  public static readonly clickReachPixels: number = 4;
  public static readonly backgroundSliceMilliseconds: number = 5;
  public static readonly firstColoringMilliseconds: number = 16;
  public static readonly coloringHoldMilliseconds: number = 250;
  public static readonly wrapChunkLines: number = 512;
  public static readonly wrapAtOnceLines: number = 10_000;
  public static readonly highlightAheadLines: number = 1_000;
  public static readonly caretBlinkMilliseconds: number = 500;
  public static readonly reducedMotionQuery: string = "(prefers-reduced-motion: reduce)";
  public static readonly statusSliceMilliseconds: number = 2;
  public static readonly plainSegmentClass: string = "nol-code-editor-plain";
  public static readonly tokenClassPrefix: string = "nol-code-editor-token-";
  public static readonly tokenStyleAttribute: string = "data-nol-code-tokens";
  public static readonly rowClassPrefix: string = "nol-code-editor-row-";
  public static readonly foldOpenIcon: string = "expand_more";
  public static readonly foldClosedIcon: string = "chevron_right";
  public static readonly inherit: string = "inherit";
  public static readonly manyLines: string = "lines";
  public static readonly unchangedWord: string = "unchanged";
  public static readonly keyEnter: string = "Enter";
  public static readonly keyEscape: string = "Escape";
  public static readonly plainTextLabel: string = "Text";
  public static readonly regionRole: string = "region";
  public static readonly findLabel: string = "Find";
  public static readonly replaceLabel: string = "Replace";
  public static readonly matchCaseLabel: string = "Match case";
  public static readonly wholeWordLabel: string = "Match whole word";
  public static readonly regexLabel: string = "Use regular expression";
  public static readonly previousMatchLabel: string = "Previous match";
  public static readonly nextMatchLabel: string = "Next match";
  public static readonly findInSelectionLabel: string = "Find in selection";
  public static readonly showReplaceLabel: string = "Show Replace";
  public static readonly hideReplaceLabel: string = "Hide Replace";
  public static readonly showReplaceIcon: "chevron_right" = "chevron_right";
  public static readonly hideReplaceIcon: "keyboard_arrow_down" = "keyboard_arrow_down";
  public static readonly closeLabel: string = "Close";
  public static readonly replaceOneLabel: string = "Replace";
  public static readonly replaceAllLabel: string = "Replace all";
  public static readonly noResults: string = "No results";
  public static readonly invalidPattern: string = "Invalid pattern";
  public static readonly unknownPosition: string = "?";
  public static readonly ofWord: string = "of";
  public static readonly moreMatches: string = "+";
  public static readonly beforeLineParameter: string = "beforeLine";
  public static readonly rowCountParameter: string = "rowCount";
  public static readonly startLineParameter: string = "startLine";
  public static readonly lineCountParameter: string = "lineCount";
  public static readonly lineParameter: string = "line";
  public static readonly styleElement: "style" = "style";
  public static readonly findKeys: string = "mod+f";
  public static readonly findAlternateKeys: string = "mod+shift+f";
  public static readonly replaceMacKeys: string = "cmd+alt+f";
  public static readonly replaceKeys: string = "ctrl+h";
  public static readonly closeFindKeys: string = "escape";
  public static readonly foldKeys: string = "ctrl+shift+BracketLeft";
  public static readonly foldMacKeys: string = "cmd+alt+BracketLeft";
  public static readonly unfoldKeys: string = "ctrl+shift+BracketRight";
  public static readonly unfoldMacKeys: string = "cmd+alt+BracketRight";
  public static readonly scrollLineUpKeys: string = "ctrl+up";
  public static readonly scrollLineUpMacKeys: string = "ctrl+pageup";
  public static readonly scrollLineDownKeys: string = "ctrl+down";
  public static readonly scrollLineDownMacKeys: string = "ctrl+pagedown";
  public static readonly scrollPageUpKeys: string = "alt+pageup";
  public static readonly scrollPageUpMacKeys: string = "cmd+pageup";
  public static readonly scrollPageDownKeys: string = "alt+pagedown";
  public static readonly scrollPageDownMacKeys: string = "cmd+pagedown";
  public static readonly lineClass: string = "nol-code-editor-line";
  public static readonly changeClass: string = "nol-code-editor-change";
  public static readonly lineNumberClass: string = "nol-code-editor-line-number";
  public static readonly paintClass: string = "nol-code-editor-paint";
  public static readonly codeRowClass: string = "nol-code-editor-row";
  public static readonly rowSpacerClass: string = "nol-code-editor-row-spacer";
  public static readonly rowFoldClass: string = "nol-code-editor-row-fold";
  public static readonly rightToLeft: string = "rtl";
  public static readonly textStartProperty: string = "--nol-code-editor-text-start";
  public static readonly lineFoldClass: string = "nol-code-editor-line-fold";
  public static readonly foldToggleClass: string = "nol-code-editor-fold-toggle";
  public static readonly foldIconClass: string = "nol-code-editor-fold-icon";
  public static readonly foldClosedClass: string = "nol-code-editor-fold-closed";
  public static readonly foldMarkClass: string = "nol-code-editor-fold-mark";
  public static readonly foldMarkedClass: string = "nol-code-editor-fold-marked";
  public static readonly foldTailClass: string = "nol-code-editor-fold-tail";
  public static readonly scrollerClass: string = "nol-code-editor-scroller";
  public static readonly inputClass: string = "nol-code-editor-input";
  public static readonly caretClass: string = "nol-code-editor-caret";
  public static readonly matchClass: string = "nol-code-editor-match";
  public static readonly signClass: string = "nol-code-editor-sign";
  public static readonly numberClass: string = "nol-code-editor-number";
  public static readonly findFieldClass: string = "nol-find-bar-field";
  public static readonly codeEditorClass: string = "nol-code-editor";
  public static readonly pictureClass: string = "nol-code-editor-picture";
  public static readonly focusedClass: string = "nol-code-editor-focused";
  public static readonly focusedClassBinding: string = `[class.${Resources.focusedClass}]`;
  public static readonly draggingClass: string = "nol-code-editor-dragging";
  public static readonly draggingClassBinding: string = `[class.${Resources.draggingClass}]`;
  public static readonly gutterSelector: string = ".nol-code-editor-gutter";
  public static readonly textOnlyClass: string = "nol-code-editor-text-only";
  public static readonly textOnlyClassBinding: string = `[class.${Resources.textOnlyClass}]`;
  public static readonly transparentClass: string = "nol-code-editor-transparent";
  public static readonly transparentClassBinding: string = `[class.${Resources.transparentClass}]`;
  public static readonly wrapClass: string = "nol-code-editor-wrap";
  public static readonly wrapClassBinding: string = `[class.${Resources.wrapClass}]`;
  public static readonly strongClass: string = "nol-code-editor-strong";
  public static readonly strongClassBinding: string = `[class.${Resources.strongClass}]`;
  public static readonly platformMac: string = "mac";
  public static readonly codeTextClass: string = "nol-code-text";
  public static readonly findBarClass: string = "nol-find-bar";
  public static readonly findCommand: string = "editor.action.find";
  public static readonly replaceCommand: string = "editor.action.replace";
  public static readonly closeFindCommand: string = "editor.action.closeFind";
  public static readonly foldCommand: string = "editor.fold";
  public static readonly unfoldCommand: string = "editor.unfold";
  public static readonly scrollLineUpCommand: string = "editor.scrollLineUp";
  public static readonly scrollLineDownCommand: string = "editor.scrollLineDown";
  public static readonly scrollPageUpCommand: string = "editor.scrollPageUp";
  public static readonly scrollPageDownCommand: string = "editor.scrollPageDown";
  public static readonly findVisibleKey: string = "findVisible";
  public static readonly backgroundJobFailedExceptionName: string = "BackgroundJobFailedException";
  public static readonly decimalRadix: number = 10;
  public static readonly period: string = ".";
  public static readonly backgroundJobPhrase: string = "The background job";
  public static readonly failedInWorkerPhrase: string = "failed in the worker:";
  public static readonly pastDocumentPhrase: string = "The lines must end within the document's";

  public static segmentClass(registry: TokenTypeRegistry, segment: LineSegment): string {
    const classes: IReadOnlyList<string> = TokenStyles.classesOf(registry, segment.type, segment.modifiers, Resources.tokenClassPrefix);

    return classes.any() ? Resources.formatClassList(classes) : Resources.plainSegmentClass;
  }

  public static formatCodeLabel(language: string): string {
    return `${language} code`;
  }

  public static formatTextDescription(lines: number): string {
    return `${lines.toLocaleString(Resources.digitGroups)} lines; focus it and scroll to read past the lines shown`;
  }

  public static formatClassList(classes: IReadOnlyList<string>): string {
    return classes.aggregate(Resources.empty, (total, t) => total === Resources.empty ? t : `${total}${Resources.space}${t}`);
  }

  // A view that runs from right to left scrolls to negative places, and its line numbers stand at the right.
  public static formatCodeClip(scrollLeft: number): string | null {
    return scrollLeft === 0 ? null : `inset(0 ${Math.max(0, -scrollLeft)}px 0 ${Math.max(0, scrollLeft)}px)`;
  }

  public static rowClass(kind: CodeRowKind): string {
    return `${Resources.rowClassPrefix}${kind.toLowerCase()}`;
  }

  public static formatMatches(position: number, count: number, complete: boolean): string {
    const place: string = position === 0 ? Resources.unknownPosition : position.toLocaleString(Resources.digitGroups);

    return `${place} ${Resources.ofWord} ${count.toLocaleString(Resources.digitGroups)}${complete ? Resources.empty : Resources.moreMatches}`;
  }

  public static formatBackgroundJobFailed(job: string, reason: string): string {
    return `${Resources.backgroundJobPhrase} ${job} ${Resources.failedInWorkerPhrase} ${reason.replace(Resources.finalPeriodPattern, Resources.empty)}${Resources.period}`;
  }

  public static formatPastDocument(lineCount: number): string {
    return `${Resources.pastDocumentPhrase} ${lineCount} ${Resources.manyLines}${Resources.period}`;
  }

  public static formatHidden(count: number): string {
    return `${count} ${Resources.unchangedWord} ${Resources.manyLines}`;
  }
}
