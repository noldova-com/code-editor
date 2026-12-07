/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { CodeGutterAction, CodeGutterActions, CodeGutterMarker } from "@noldova/code.editor.angular";
import { List } from "@noldova/context.collections";
import { DiffSide, LineChange } from "@noldova/code.editor.diff";
import { describe, expect, it } from "vitest";

import { DiffAction } from "../../../src/app/models/diff-action.ts";
import { DiffMarks } from "../../../src/app/models/diff-marks.ts";
import { ListedActions } from "../../fixtures/listed-actions.fixture.ts";

const STAGE: DiffAction = new DiffAction("stage", "add", "Stage change");
const CHANGED: LineChange = new LineChange(0, 1, 2, 1, 2);
const INSERTED: LineChange = new LineChange(1, 3, 3, 3, 4);

describe(DiffMarks.name, () => {
  it("gives no actions for a change its source gives none, nor without a source", () => {
    const empty: ListedActions = new ListedActions([]);

    expect([new DiffMarks(null, empty, false).actionsAt(CHANGED, DiffSide.Modified), DiffMarks.none.actionsAt(CHANGED, DiffSide.Modified)]).toEqual([null, null]);
  });

  it("places a change's actions on the modified side side by side, and inline on the original side for a change that removes lines, else the modified side", () => {
    const actions: ListedActions = new ListedActions([STAGE]);
    const sideBySide: DiffMarks = new DiffMarks(null, actions, false);
    const inline: DiffMarks = new DiffMarks(null, actions, true);

    expect([sideBySide.actionsAt(CHANGED, DiffSide.Original), Object.isNull(sideBySide.actionsAt(CHANGED, DiffSide.Modified)), Object.isNull(inline.actionsAt(CHANGED, DiffSide.Original)),
      inline.actionsAt(CHANGED, DiffSide.Modified), inline.actionsAt(INSERTED, DiffSide.Original), Object.isNull(inline.actionsAt(INSERTED, DiffSide.Modified))])
      .toEqual([null, false, false, null, null, false]);
  });

  it("places a change's actions on the side it is given outside inline, as the original side for a view whose modified side is missing", () => {
    const marks: DiffMarks = new DiffMarks(null, new ListedActions([STAGE]), false, DiffSide.Original);

    expect([Object.isNull(marks.actionsAt(CHANGED, DiffSide.Original)), marks.actionsAt(CHANGED, DiffSide.Modified)]).toEqual([false, null]);
  });

  it("makes one set of actions per change, which its first row shows and its other rows hover, asking its source once, and none for a change given none", () => {
    const source: ListedActions = new ListedActions([]).given(CHANGED.index, [STAGE]);
    const marks: DiffMarks = new DiffMarks(null, source, false);
    const group: CodeGutterActions | null = marks.groupOf(CHANGED);

    expect([marks.actionsAt(CHANGED, DiffSide.Modified) === group, marks.groupOf(CHANGED) === group, group?.actions.toArray(), marks.groupOf(INSERTED), marks.groupOf(INSERTED),
      source.asked, DiffMarks.none.groupOf(CHANGED)]).toEqual([true, true, [STAGE], null, null, [CHANGED, INSERTED], null]);
  });

  it("shows the current change's actions, and gives no event for a marker without its change's actions or an action its change wasn't given", () => {
    const marks: DiffMarks = new DiffMarks(0, new ListedActions([STAGE]), false);
    const shown: boolean | undefined = marks.actionsAt(CHANGED, DiffSide.Modified)?.shown;
    const owned: CodeGutterMarker = new CodeGutterMarker(1, "+", "red", null, false, marks.groupOf(CHANGED));
    const foreign: CodeGutterMarker = new CodeGutterMarker(1, "+", "red");
    const copied: CodeGutterMarker = new CodeGutterMarker(1, "+", "red", null, false, new CodeGutterActions(new List<CodeGutterAction>([STAGE])));

    expect([shown, marks.eventOf(owned, STAGE)?.change, marks.eventOf(owned, new CodeGutterAction("other", "add", "Other")), marks.eventOf(foreign, STAGE), marks.eventOf(copied, STAGE)])
      .toEqual([true, CHANGED, null, null, null]);
  });
});
