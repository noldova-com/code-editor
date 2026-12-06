/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";

import { CodeGutterAction } from "../../../../src/app/models/decorations/code-gutter-action.ts";
import { CodeGutterActions } from "../../../../src/app/models/decorations/code-gutter-actions.ts";
import { CodeGutterMarker } from "../../../../src/app/models/decorations/code-gutter-marker.ts";

describe("CodeGutterMarker", () => {
  it("takes its line, sign, color, edge and whether it colors the number, its strip actions and its run's actions, none and not by default, and refuses a negative or fractional one", () => {
    const marker: CodeGutterMarker = new CodeGutterMarker(0, "!", "red");

    expect([marker.line, marker.text, marker.color, marker.edge, marker.colorsNumber, marker.actions, marker.group]).toEqual([0, "!", "red", null, false, null, null]);
    const stage: CodeGutterAction = new CodeGutterAction("stage", "add", "Stage change");
    const actions: CodeGutterActions = new CodeGutterActions(new List<CodeGutterAction>([stage]));
    expect(new CodeGutterMarker(1, "!", "red", null, false, null, actions).group).toBe(actions);
    expect([new CodeGutterMarker(0, "!", "red", null, false, actions).actions, actions.actions.toArray(), actions.shown, new CodeGutterActions(new List<CodeGutterAction>(), true).shown,
      [stage.id, stage.icon, stage.label]]).toEqual([actions, [stage], false, true, ["stage", "add", "Stage change"]]);
    expect([new CodeGutterMarker(0, "!", "red", "blue", true).edge, new CodeGutterMarker(0, "!", "red", "blue", true).colorsNumber]).toEqual(["blue", true]);
    expect(() => new CodeGutterMarker(-1, "!", "red")).toThrow(expect.objectContaining({ parameterName: "line" }));
    expect(() => new CodeGutterMarker(1.5, "!", "red")).toThrow(ArgumentOutOfRangeException);
  });
});
