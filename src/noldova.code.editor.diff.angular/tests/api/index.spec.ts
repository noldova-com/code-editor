/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { CodeBarAction, CodeGutterAction } from "@noldova/code.editor.angular";
import { DiffSide, LineChange } from "@noldova/code.editor.diff";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";

import { DiffAction, DiffActionEvent, DiffBar, DiffBarActionEvent, DiffEditorClasses, DiffEditorCommands, DiffEditorComponent, DiffEditorContribution, DiffEditorFeatures,
  DiffEditorRegistries, DiffEditorSettings, DiffLayout, DiffPlace, DiffWorker } from "../../src/api/index.ts";
import { Resources } from "../../src/resources.ts";

describe("the package's API", () => {
  it("exports the diff editor, its layouts, its commands, its settings, its registries and its worker", () => {
    expect([DiffEditorComponent, DiffEditorContribution, DiffEditorRegistries, DiffPlace, DiffWorker].every(t => !Object.isUndefined(t))).toBe(true);
    expect([DiffEditorFeatures.navigator.name, DiffEditorFeatures.inDiffEditor.name]).toEqual([Resources.navigatorFeature, Resources.inDiffEditorCondition]);
    expect([DiffEditorClasses.host, DiffEditorClasses.inline, DiffEditorClasses.pane, DiffEditorClasses.status].every(t => !String.isNullOrEmpty(t))).toBe(true);
    expect(DiffEditorCommands.all.toArray()).toEqual([DiffEditorCommands.nextChange, DiffEditorCommands.previousChange]);
    expect(Object.values(DiffLayout)).toEqual([DiffLayout.Automatic, DiffLayout.SideBySide, DiffLayout.Inline]);
    expect(DiffEditorSettings.all.toArray()).toEqual([DiffEditorSettings.contextLines, DiffEditorSettings.minimumHiddenLines, DiffEditorSettings.characterDiffLimit,
      DiffEditorSettings.inlineBreakpoint, DiffEditorSettings.showWhitespaceChanges]);
    expect(DiffEditorSettings.all.select(t => t.defaultValue).toArray()).toEqual([3, 3, 20000, 50, false]);
  });

  it("exports a change's bar, with its own colors or none, and the click on its action", () => {
    const action: CodeBarAction = new CodeBarAction("keep", "Keep");
    const plain: DiffBar = new DiffBar(DiffSide.Original, "Note", null, new List<CodeBarAction>([action]));
    const colored: DiffBar = new DiffBar(DiffSide.Modified, "Note", "check", new List<CodeBarAction>(), "red", "blue");
    const change: LineChange = new LineChange(0, 1, 2, 1, 3);
    const event: DiffBarActionEvent = new DiffBarActionEvent(change, plain, action);

    expect([plain.side, plain.note, plain.icon, plain.actions.toArray(), plain.background, plain.color]).toEqual([DiffSide.Original, "Note", null, [action], null, null]);
    expect([colored.side, colored.icon, colored.background, colored.color]).toEqual([DiffSide.Modified, "check", "red", "blue"]);
    expect([event.change, event.bar, event.action]).toEqual([change, plain, action]);
  });

  it("exports a change's strip action, a gutter action of its own, and the click on it", () => {
    const action: DiffAction = new DiffAction("stage", "add", "Stage change");
    const change: LineChange = new LineChange(0, 1, 2, 1, 3);
    const event: DiffActionEvent = new DiffActionEvent(change, action);

    expect([action.id, action.icon, action.label, action instanceof CodeGutterAction, event.change, event.action]).toEqual(["stage", "add", "Stage change", true, change, action]);
  });
});
