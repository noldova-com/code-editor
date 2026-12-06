/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { CodeGutterAction, CodeGutterMarker } from "@noldova/code.editor.angular";
import { DiffSide, LineChange } from "@noldova/code.editor.diff";
import { type IReadOnlyList, List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";

import type { IDiffActions } from "../../../src/app/interfaces/i-diff-actions.ts";
import { DiffAction } from "../../../src/app/models/diff-action.ts";
import { DiffMarks } from "../../../src/app/models/diff-marks.ts";

const STAGE: DiffAction = new DiffAction("stage", "add", "Stage change");
const CHANGED: LineChange = new LineChange(0, 1, 2, 1, 2);
const INSERTED: LineChange = new LineChange(1, 3, 3, 3, 4);

describe(DiffMarks.name, () => {
  it("gives no actions for a change its source gives none, nor without a source", () => {
    const empty: IDiffActions = { actionsOf: (): IReadOnlyList<DiffAction> => new List<DiffAction>() };

    expect([new DiffMarks(null, empty, false).actionsAt(CHANGED, DiffSide.Modified), DiffMarks.none.actionsAt(CHANGED, DiffSide.Modified)]).toEqual([null, null]);
  });

  it("places a change's actions on the modified side side by side, and inline on the original side for a change that removes lines, else the modified side", () => {
    const actions: IDiffActions = { actionsOf: (): IReadOnlyList<DiffAction> => new List<DiffAction>([STAGE]) };
    const sideBySide: DiffMarks = new DiffMarks(null, actions, false);
    const inline: DiffMarks = new DiffMarks(null, actions, true);

    expect([sideBySide.actionsAt(CHANGED, DiffSide.Original), sideBySide.actionsAt(CHANGED, DiffSide.Modified) === null, inline.actionsAt(CHANGED, DiffSide.Original) === null,
      inline.actionsAt(CHANGED, DiffSide.Modified), inline.actionsAt(INSERTED, DiffSide.Original), inline.actionsAt(INSERTED, DiffSide.Modified) === null])
      .toEqual([null, false, false, null, null, false]);
  });

  it("shows the current change's actions, and gives no event for a marker it doesn't own or an action its change wasn't given", () => {
    const marks: DiffMarks = new DiffMarks(0, { actionsOf: (): IReadOnlyList<DiffAction> => new List<DiffAction>([STAGE]) }, false);
    const shown: boolean | undefined = marks.actionsAt(CHANGED, DiffSide.Modified)?.shown;
    const owned: CodeGutterMarker = marks.own(new CodeGutterMarker(1, "+", "red"), CHANGED);
    const foreign: CodeGutterMarker = new CodeGutterMarker(1, "+", "red");

    expect([shown, marks.eventOf(owned, STAGE)?.change, marks.eventOf(owned, new CodeGutterAction("other", "add", "Other")), marks.eventOf(foreign, STAGE)])
      .toEqual([true, CHANGED, null, null]);
  });
});
