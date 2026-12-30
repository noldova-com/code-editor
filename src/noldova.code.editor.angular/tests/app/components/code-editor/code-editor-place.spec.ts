/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TextDocument } from "@noldova/code.editor";
import { List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";

import { CodeDecorations } from "../../../../src/app/models/decorations/code-decorations.ts";
import { CodeEmbeddedLines } from "../../../../src/app/models/rows/code-embedded-lines.ts";
import type { CodeInsertedRows } from "../../../../src/app/models/rows/code-inserted-rows.ts";
import type { CodePlace } from "../../../../src/app/models/rows/code-place.ts";
import { EmbeddedFixture } from "../../../fixtures/embedded.fixture.ts";
import { EditorFixture } from "../../../fixtures/editor.fixture.ts";
import { WrapFixture } from "../../../fixtures/wrap.fixture.ts";

describe("CodeEditorComponent's place", () => {
  const text: string = Array.from({ length: 100 }, (_, i) => `line ${i} ${WrapFixture.words}`).join("\n");
  const topOf = (view: EditorFixture): number => {
    const top: number = view.scroller.getBoundingClientRect().top;
    const box: DOMRect | undefined = view.all(".nol-code-editor-line").find(t => t.textContent.startsWith("line 40 "))?.getBoundingClientRect();

    return Object.isUndefined(box) ? Number.NaN : (top - box.top) / box.height;
  };

  it.each([["ltr", 60], ["rtl", -60]])("is none at the start, and shows the same part of the same row in another view, sideways too, without telling a scroll (%s)", async (direction, sideways) => {
    const first: EditorFixture = await EditorFixture.renderAsync(text);
    first.host.dir = direction;
    const none: CodePlace | null = first.editor.place();
    first.scroller.scrollLeft = sideways;
    await first.scrollToAsync(40.5 * first.lineBox(0).height);
    const place: CodePlace | null = first.editor.place();
    const left: number = topOf(first);
    const second: EditorFixture = await EditorFixture.renderAsync(text);
    second.host.dir = direction;
    const told: number[] = [];
    second.editor.scrollChange.subscribe(t => told.push(t));
    second.editor.showPlace(place);
    const waiting: CodePlace | null = second.editor.place();
    await second.stableAsync();
    await EditorFixture.nextFrameAsync();
    await EditorFixture.nextFrameAsync();

    expect([none, place?.line, waiting === place]).toEqual([null, 40, true]);
    expect(topOf(second)).toBeCloseTo(left, 1);
    expect(second.scroller.scrollLeft).toBeCloseTo(sideways, 0);
    expect(told).toEqual([]);

    await second.scrollToAsync(0);
    expect(told).toEqual([0]);
  });

  it("shows an embedded line that stands after the last line", async () => {
    const first: EditorFixture = await EditorFixture.renderAsync(text);
    await first.scrollToAsync(40 * first.lineBox(0).height);
    const place: CodePlace | null = first.editor.place()?.atEmbedded(1, 30) ?? null;
    const rows: List<CodeInsertedRows> = new List<CodeInsertedRows>([new CodeEmbeddedLines(1, TextDocument.fromText(text), 0, 60)]);
    const view: EmbeddedFixture = await EmbeddedFixture.renderAsync("only", [new CodeDecorations(undefined, undefined, undefined, rows)]);
    view.editor.showPlace(place);
    await view.stableAsync();
    await EditorFixture.nextFrameAsync();
    const shown: CodePlace | null = view.editor.place();

    expect([place?.line, shown?.line, shown?.embeddedLine]).toEqual([1, 0, 30]);
  });

  it("goes to the start for no place, and stays where it is for a place on a line the text doesn't have", async () => {
    const first: EditorFixture = await EditorFixture.renderAsync(text);
    await first.scrollToAsync(40 * first.lineBox(0).height);
    const place: CodePlace | null = first.editor.place();
    first.editor.showPlace(null);
    await first.stableAsync();
    const short: EditorFixture = await EditorFixture.renderAsync(text.split("\n").slice(0, 30).join("\n"));
    await short.scrollToAsync(5 * short.lineBox(0).height);
    const before: number = short.scroller.scrollTop;
    short.editor.showPlace(place);
    await short.stableAsync();

    expect([first.scroller.scrollTop, first.editor.place()]).toEqual([0, null]);
    expect(short.scroller.scrollTop).toBe(before);
  });
});
