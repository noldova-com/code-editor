/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { type ITokenizerState, type LineTokens, Required } from "@noldova/code.editor";
import { TextMateSettings } from "@noldova/code.editor.textmate";
import { TextMateTokenizer } from "@noldova/code.editor.textmate/services/text-mate-tokenizer.js";
import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";

import { PageFake } from "../fixtures/page.fixture.js";
import { StaleState } from "../fixtures/stale-state.fixture.js";
import { TextMateFixture } from "../fixtures/text-mate.fixture.js";
import { Expect } from "../support/expect.js";
import { PatternWatch } from "../support/pattern-watch.js";

@TestClass
export class TextMateTokenizerTests {
  @TestMethod
  public async givesEachPartOfALineItsTypeLeavingOperatorsAndPunctuationPlain(): Promise<void> {
    using typescript = await TextMateFixture.tokenizerAsync(TextMateFixture.registries(), "ts");
    const text = "const answer = 42; if (/a+/.test(s)) return; // note";

    const tokens = typescript.tokenizeLine(text, typescript.initialState);

    Expect.same(["keyword", "variable", "number", "keyword.control", "string.regexp", "keyword.control", "comment", null],
      ["const", "answer", "42", "if", "a+", "return", "// note", "="].map(t => TextMateTokenizerTests.typeOf(text, tokens, t)));
    Assert.isTrue(tokens.tokens.all(t => t.start < t.end && t.end <= text.length && t.modifiers.count() === 0));
  }

  @TestMethod
  public async carriesACommentThatCrossesLinesInTheStateBetweenThem(): Promise<void> {
    using typescript = await TextMateFixture.tokenizerAsync(TextMateFixture.registries(), "typescript");

    const first = typescript.tokenizeLine("let a = 1; /* open", typescript.initialState);
    const second = typescript.tokenizeLine("still */ let b = 3;", first.endState);
    const plain = typescript.tokenizeLine("let c = 2;", typescript.initialState);

    Assert.areEqual("comment", TextMateTokenizerTests.typeOf("still */ let b = 3;", second, "still"));
    Assert.areEqual("keyword", TextMateTokenizerTests.typeOf("still */ let b = 3;", second, "let"));
    Assert.areEqual(false, first.endState.equals(plain.endState));
    Assert.areEqual(true, second.endState.equals(plain.endState));
    Assert.areEqual(true, typescript.initialState.equals(typescript.initialState));
    Assert.areEqual(false, typescript.initialState.equals(plain.endState));
    Assert.areEqual(false, plain.endState.equals(typescript.initialState));
    Assert.areEqual(false, plain.endState.equals(new StaleState()));
  }

  @TestMethod
  public async carriesTheStateOfALineThatTakesLongerThanHalfASecondToTokenize(): Promise<void> {
    using typescript = await TextMateFixture.tokenizerAsync(TextMateFixture.registries(), "typescript");
    const now = Date.now.bind(Date);
    let reads = 0;
    Date.now = () => now() + 1000 * ++reads;
    let first: LineTokens;
    try {
      first = typescript.tokenizeLine("let a = 1; /* open", typescript.initialState);
    } finally {
      Date.now = now;
    }

    const second = typescript.tokenizeLine("still */ let b = 3;", first.endState);

    Assert.areEqual("keyword", TextMateTokenizerTests.typeOf("let a = 1; /* open", first, "let"));
    Assert.areEqual("comment", TextMateTokenizerTests.typeOf("let a = 1; /* open", first, "open"));
    Assert.areEqual("comment", TextMateTokenizerTests.typeOf("still */ let b = 3;", second, "still"));
  }

  @TestMethod
  public async startsFromTheBeginningForAStateOfAnotherKindAndLeavesALinePastTheLengthLimitPlain(): Promise<void> {
    using python = await TextMateFixture.tokenizerAsync(TextMateFixture.registries(), "py");
    const long = `x = "${"a".repeat(2001)}"`;

    const tokens = python.tokenizeLine("def f(): pass", new StaleState());

    Assert.areEqual("keyword", TextMateTokenizerTests.typeOf("def f(): pass", tokens, "def"));
    Assert.areEqual("function", TextMateTokenizerTests.typeOf("def f(): pass", tokens, "f()"));
    Assert.areEqual(false, tokens.endState.equals(new StaleState()));
    Expect.same([], python.tokenizeLine(long, python.initialState).tokens.toArray());
  }

  @TestMethod
  public async takesTheLengthLimitFromTheSettingForTheLanguageOrTheUser(): Promise<void> {
    const registries = TextMateFixture.registries();
    registries.settings.setUserValues({ [TextMateSettings.lineLengthLimit.id]: 12, "[python]": { [TextMateSettings.lineLengthLimit.id]: 4 } });

    using python = await TextMateFixture.tokenizerAsync(registries, "python");
    using typescript = await TextMateFixture.tokenizerAsync(registries, "typescript");

    Expect.same([], python.tokenizeLine("def f(): pass", python.initialState).tokens.toArray());
    Expect.same([], typescript.tokenizeLine("const answer = 42;", typescript.initialState).tokens.toArray());
    Assert.areEqual("keyword", TextMateTokenizerTests.typeOf("const a=1;", typescript.tokenizeLine("const a=1;", typescript.initialState), "const"));
  }

  @TestMethod
  public async freesItsGrammarsOnceDisposedSoItTokenizesNoMore(): Promise<void> {
    const tokenizer = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), createJavaScriptRegexEngine());
    const before: number = tokenizer.tokenizeLine("const a = 1;", tokenizer.initialState).tokens.count();
    tokenizer[Symbol.dispose]();

    let after: string = "tokenized";
    try {
      tokenizer.tokenizeLine("const a = 1;", tokenizer.initialState);
    } catch (error: unknown) {
      after = error instanceof Error ? error.name : String(error);
    }
    Assert.isTrue(before > 0);
    Assert.areNotEqual("tokenized", after);
  }

  @TestMethod
  public async convertsAndRunsTheRootRulesPatternsBeforeItResolvesSoATopLevelLineCompilesNoneAndALineEnteringDeeperRulesCompilesTheirs(): Promise<void> {
    const engine = createJavaScriptRegexEngine();
    const made: TextMateTokenizer[] = [];
    const compiledMaking: number = await PatternWatch.compiledWhileAsync(async () => {
      made.push(await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), engine));
    });
    using tokenizer = Required.at(made, 0);
    let state: ITokenizerState = tokenizer.initialState;

    const compiledByLine: readonly number[] = ["value;", "export function size(text: string): number {", "  return text.length; // note", "}"].map(line =>
      PatternWatch.compiledWhile(() => {
        state = tokenizer.tokenizeLine(line, state).endState;
      }));

    Assert.isTrue(compiledMaking > 0);
    Assert.areEqual(0, Required.at(compiledByLine, 0));
    Assert.isTrue(Required.at(compiledByLine, 1) > 0);
  }

  @TestMethod
  public async startsWarmingTheRestOnlyOnceItTokenizesItsFirstLine(): Promise<void> {
    const page = new PageFake();
    using tokenizer = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), createJavaScriptRegexEngine(), undefined,
      undefined, page);
    const framesMade: number = page.frameRequests;

    tokenizer.tokenizeLine("value;", tokenizer.initialState);
    tokenizer.tokenizeLine("value;", tokenizer.initialState);

    Assert.areEqual(0, framesMade);
    Assert.areEqual(1, page.frameRequests);
  }

  @TestMethod
  public async stopsWarmingTheRestOnceDisposed(): Promise<void> {
    const page = new PageFake();
    const tokenizer = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), createJavaScriptRegexEngine(), undefined,
      undefined, page);
    tokenizer.tokenizeLine("value;", tokenizer.initialState);

    tokenizer[Symbol.dispose]();

    Expect.same([1], page.cancelledFrames);
  }

  private static typeOf(text: string, tokens: LineTokens, part: string): string | null {
    const start = text.indexOf(part);

    return tokens.tokens.firstOrDefault(t => t.start <= start && start < t.end)?.type ?? null;
  }
}
