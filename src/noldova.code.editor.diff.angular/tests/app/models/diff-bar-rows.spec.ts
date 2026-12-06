/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { CodeBar, CodeBarAction, CodeBarActionEvent } from "@noldova/code.editor.angular";
import { List } from "@noldova/context.collections";
import { ArgumentException } from "@noldova/context.exceptions";
import { describe, expect, it } from "vitest";

import { DiffBarRows } from "../../../src/app/models/diff-bar-rows.ts";

describe(DiffBarRows.name, () => {
  it("refuses a click on a bar the diff view didn't draw, naming the bar", () => {
    const action: CodeBarAction = new CodeBarAction("keep", "Keep");
    const foreign: CodeBar = new CodeBar("other", 0, "Other", null, new List<CodeBarAction>([action]));

    const click: () => void = () => DiffBarRows.eventOf(new CodeBarActionEvent(foreign, action));

    expect(click).toThrow(ArgumentException);
    expect(click).toThrow(expect.objectContaining({ parameterName: "event", message: expect.stringContaining("the bar \"other\"") }));
  });
});
