/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ComponentFixture } from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";
import { BuiltInTokenTypes, type ILanguageDefinition, type ILineTokenizer, TokenTypeDefinition } from "@noldova/code.editor";
import { type IReadOnlyList, List } from "@noldova/context.collections";
import { describe, expect, it } from "vitest";

import type { CodeTextComponent } from "../../../../src/app/components/code-text/code-text.component.ts";
import { CodeEditorRegistries } from "../../../../src/app/services/code-editor-registries.ts";
import { CodeTextFixture } from "../../../fixtures/code-text.fixture.ts";
import { DomWait } from "../../../fixtures/dom-wait.fixture.ts";
import { FixedHighlighter } from "../../../fixtures/fixed-highlighter.fixture.ts";
import { KindTokenizer } from "../../../fixtures/kind-tokenizer.fixture.ts";
import { PageStyle } from "../../../fixtures/page-style.fixture.ts";
import { StyleColor } from "../../../fixtures/style-color.fixture.ts";
import { TextRun } from "../../../fixtures/text-run.fixture.ts";
import { TinyTokenizer } from "../../../fixtures/tiny-tokenizer.fixture.ts";
import { TokenKind } from "../../../fixtures/token-kind.fixture.ts";

describe("CodeTextComponent", () => {
  const shownAsync = async (host: HTMLElement, description: string, condition: (runs: readonly TextRun[]) => boolean): Promise<readonly TextRun[]> => {
    await DomWait.untilAsync(description, () => condition(TextRun.runsOf(host)));

    return TextRun.runsOf(host);
  };

  it("colors each token by its kind, keeps the text between tokens plain, and carries the tokenizer's state from line to line", async () => {
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render("let a = 1;\nx /* open\nstill */ let b\n", new TinyTokenizer());
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    const keyword: string = PageStyle.styleOf(StyleColor.Text, "--nol-code-keyword", host);
    const comment: string = PageStyle.styleOf(StyleColor.Text, "--nol-code-comment", host);
    const plain: string = getComputedStyle(host).color;

    const runs: readonly TextRun[] = await shownAsync(host, "the comment colors the third line", t => t.some(u => u.text === "still */" && u.color === comment));

    expect(runs.map(t => [t.text, t.color])).toEqual([["let", keyword], [" a = 1;", plain], ["x ", plain], ["/* open", comment], ["still */", comment], [" let b", plain]]);
  });

  it("shows the text plain until its language's tokenizer is ready, then colors it", async () => {
    const pending: PromiseWithResolvers<ILineTokenizer> = Promise.withResolvers<ILineTokenizer>();
    const language: ILanguageDefinition = FixedHighlighter.register(TestBed.inject(CodeEditorRegistries).registries, () => pending.promise);
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.renderLanguage("let a", language.id);
    const host: HTMLElement = fixture.nativeElement;
    const plain: string = getComputedStyle(host).color;
    const keyword: string = PageStyle.styleOf(StyleColor.Text, "--nol-code-keyword", host);

    const before: readonly TextRun[] = await shownAsync(host, "the text shows", t => t.length > 0);
    pending.resolve(new TinyTokenizer());
    const after: readonly TextRun[] = await shownAsync(host, "the keyword is colored", t => t.some(u => u.color === keyword));

    expect([before.map(t => [t.text, t.color]), after.map(t => [t.text, t.color])]).toEqual([[["let a", plain]], [["let", keyword], [" a", plain]]]);
  });

  it("shows the text plain without a tokenizer, one line a row, an empty line a row of its own", async () => {
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render("a\n\n  b", null);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    const height: number = Number.parseFloat(getComputedStyle(host).lineHeight);

    const runs: readonly TextRun[] = await shownAsync(host, "the third line shows", t => t.some(u => u.text === "  b"));

    expect(runs.map(t => [t.text, t.color])).toEqual([["a", getComputedStyle(host).color], ["  b", getComputedStyle(host).color]]);
    const top: number = runs[0]?.top ?? 0;
    expect([runs.map(t => Math.round(t.top - top)), Math.round(host.getBoundingClientRect().height)]).toEqual([[0, Math.round(2 * height)], Math.round(3 * height)]);
  });

  it("colors every built-in token type with its code color from the kit", async () => {
    const types: readonly string[] = BuiltInTokenTypes.types.select(t => t.id).toArray();
    const variables: ReadonlyMap<string, string> = new Map([["keyword.control", "--nol-code-control"], ["string.regexp", "--nol-code-regex"]]);
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render("x".repeat(types.length), new KindTokenizer(new List<TokenKind>(types.map(t => new TokenKind(t)))));
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    const expected: readonly string[] = types.map(t => PageStyle.styleOf(StyleColor.Text, variables.get(t) ?? `--nol-code-${t}`, host));

    const runs: readonly TextRun[] = await shownAsync(host, "the last token is colored", t => t.length === types.length && t.at(-1)?.color === expected.at(-1));

    expect(runs.map(t => t.color)).toEqual(expected);
  });

  it("colors an app's own type by its parent's color, styles its modifiers from their variables, and leaves an unknown type plain", async () => {
    TestBed.inject(CodeEditorRegistries).registries.tokenTypes.registerType(new TokenTypeDefinition("keyword.declaration", undefined, "keyword"));
    const kinds: IReadOnlyList<TokenKind> = new List<TokenKind>([new TokenKind("keyword.declaration", ["deprecated"]), new TokenKind("keyword"), new TokenKind("made.up", ["unregistered"])]);
    const fixture: ComponentFixture<CodeTextComponent> = CodeTextFixture.render("abc", new KindTokenizer(kinds));
    const host: HTMLElement = fixture.nativeElement;
    host.style.setProperty("--nol-code-modifier-deprecated-text-decoration", "line-through");
    await fixture.whenStable();
    const keyword: string = PageStyle.styleOf(StyleColor.Text, "--nol-code-keyword", host);

    const runs: readonly TextRun[] = await shownAsync(host, "the tokens are colored", t => t.length === 3 && t[0]?.color === keyword);

    expect(runs.map(t => [t.text, t.color, t.textDecorationLine])).toEqual([["a", keyword, "line-through"], ["b", keyword, "none"], ["c", getComputedStyle(host).color, "none"]]);
  });
});
