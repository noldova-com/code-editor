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
import { TextMateSettings, TextMateTokenizer } from "@noldova/code.editor.textmate";
import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";

import { StaleState } from "../fixtures/stale-state.fixture.js";
import { TextMateFixture } from "../fixtures/text-mate.fixture.js";
import { Expect } from "../support/expect.js";
import { PatternWatch } from "../support/pattern-watch.js";

@TestClass
export class TextMateTokenizerTests {
  @TestMethod
  public async givesEachPartOfALineItsTypeLeavingOperatorsAndPunctuationPlain(): Promise<void> {
    const typescript = await TextMateFixture.tokenizerAsync(TextMateFixture.registries(), "ts");
    const text = "const answer = 42; if (/a+/.test(s)) return; // note";

    const tokens = typescript.tokenizeLine(text, typescript.initialState);

    Expect.same(["keyword", "variable", "number", "keyword.control", "string.regexp", "keyword.control", "comment", null],
      ["const", "answer", "42", "if", "a+", "return", "// note", "="].map(t => TextMateTokenizerTests.typeOf(text, tokens, t)));
    Assert.isTrue(tokens.tokens.all(t => t.start < t.end && t.end <= text.length && t.modifiers.count() === 0));
  }

  @TestMethod
  public async carriesACommentThatCrossesLinesInTheStateBetweenThem(): Promise<void> {
    const typescript = await TextMateFixture.tokenizerAsync(TextMateFixture.registries(), "typescript");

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
    const typescript = await TextMateFixture.tokenizerAsync(TextMateFixture.registries(), "typescript");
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
    const python = await TextMateFixture.tokenizerAsync(TextMateFixture.registries(), "py");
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

    const python = await TextMateFixture.tokenizerAsync(registries, "python");
    const typescript = await TextMateFixture.tokenizerAsync(registries, "typescript");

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
  public async convertsAndRunsTheRootRulesPatternsBeforeItResolvesAndTheRestAfterSoItsLinesCompileNone(): Promise<void> {
    const engine = createJavaScriptRegexEngine();
    const made: TextMateTokenizer[] = [];
    const compiledMaking: number = await PatternWatch.compiledWhileAsync(async () => {
      made.push(await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), engine));
    });
    using tokenizer = Required.at(made, 0);
    const compiledAfter: number = await PatternWatch.compiledWhileAsync(() => tokenizer.warmed);
    let state: ITokenizerState = tokenizer.initialState;

    const compiledTokenizing: number = PatternWatch.compiledWhile(() => {
      for (const line of ["const value = 1;", "export function size(text: string): number {", "  return text.length; // note", "}"])
        state = tokenizer.tokenizeLine(line, state).endState;
    });

    Assert.isTrue(compiledMaking > 0);
    Assert.isTrue(compiledAfter > 0);
    Assert.areEqual(0, compiledTokenizing);
  }

  @TestMethod
  public async warmsTheRestInASliceOfEachIdlePeriodForNoLongerThanItHasLeft(): Promise<void> {
    let request: PromiseWithResolvers<IdleRequestCallback> = Promise.withResolvers<IdleRequestCallback>();
    Reflect.set(globalThis, "requestIdleCallback", (callback: IdleRequestCallback): number => {
      request.resolve(callback);

      return 0;
    });
    Reflect.set(globalThis, "cancelIdleCallback", (): void => undefined);
    try {
      using tokenizer = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), createJavaScriptRegexEngine());
      const ended: Promise<null> = tokenizer.warmed.then(() => null);
      let periods: number = 0;

      const compiledWhenIdle: number = await PatternWatch.compiledWhileAsync(async () => {
        for (let idle: IdleRequestCallback | null = await request.promise; !Object.isNull(idle); idle = await Promise.race([request.promise, ended])) {
          request = Promise.withResolvers<IdleRequestCallback>();
          // The first period has more time than a slice, which ends it; each later one has time for a few steps.
          let left: number = periods === 0 ? Infinity : 3;
          idle({ didTimeout: false, timeRemaining: () => left-- });
          periods++;
        }
      });

      Assert.isTrue(compiledWhenIdle > 0);
      Assert.isTrue(periods > 1);
    } finally {
      Reflect.deleteProperty(globalThis, "requestIdleCallback");
      Reflect.deleteProperty(globalThis, "cancelIdleCallback");
    }
  }

  @TestMethod
  public async givesUpItsWaitForAnIdlePeriodOnceDisposed(): Promise<void> {
    const cancelled: number[] = [];
    Reflect.set(globalThis, "requestIdleCallback", (): number => 7);
    Reflect.set(globalThis, "cancelIdleCallback", (request: number): void => { cancelled.push(request); });
    try {
      const tokenizer = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), createJavaScriptRegexEngine());

      tokenizer[Symbol.dispose]();
      await tokenizer.warmed;

      Expect.same([7], cancelled);
    } finally {
      Reflect.deleteProperty(globalThis, "requestIdleCallback");
      Reflect.deleteProperty(globalThis, "cancelIdleCallback");
    }
  }

  @TestMethod
  public async convertsNoMorePatternsOnceDisposed(): Promise<void> {
    const engine = createJavaScriptRegexEngine();
    const tokenizer: TextMateTokenizer = await TextMateTokenizer.createAsync("typescript", () => import("@shikijs/langs/typescript"), engine);

    tokenizer[Symbol.dispose]();
    const compiledAfter: number = await PatternWatch.compiledWhileAsync(() => tokenizer.warmed);

    Assert.areEqual(0, compiledAfter);
  }

  private static typeOf(text: string, tokens: LineTokens, part: string): string | null {
    const start = text.indexOf(part);

    return tokens.tokens.firstOrDefault(t => t.start <= start && start < t.end)?.type ?? null;
  }
}
