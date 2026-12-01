/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PatternWarmup } from "@noldova/code.editor.textmate/services/pattern-warmup.js";
import type { LanguageRegistration } from "@shikijs/primitive/types";

import { RecordingEngine } from "../fixtures/recording-engine.fixture.js";
import { Expect } from "../support/expect.js";

const STAND_IN: string = String.fromCharCode(0xffff);

@TestClass
export class PatternWarmupTests {
  private static readonly OTHER: LanguageRegistration = {
    name: "other",
    scopeName: "source.other",
    patterns: [{ match: "o" }],
    repository: { word: { match: "w" } }
  };

  private static readonly LANGUAGE: LanguageRegistration = {
    name: "warm",
    scopeName: "source.warm",
    patterns: [
      { match: "a+" },
      { include: "#group" },
      { begin: "(['\"])", end: "\\1", patterns: [{ match: "a+" }, { include: "#inner" }, { include: "$self" }] },
      { include: "source.other" },
      { include: "source.other#word" },
      { include: "#missing" },
      { include: "source.none" },
      { include: "$base" }
    ],
    repository: {
      group: { patterns: [{ match: "g" }, { include: "#group" }] },
      inner: { begin: "<", end: ">", name: "meta.angle" },
      lines: { begin: "^(\\s*)-", while: "^\\1 ", patterns: [{ match: "(x)\\1" }] },
      anchored: { match: "\\Gb|\\Ac" },
      broken: { match: "(" }
    }
  };

  private static readonly ROOT: readonly string[] = ["a+", "(['\"])", "w", "g", "o"];

  @TestMethod
  public warmsTheRootRulesPatternsFirstThenEachDeeperLevelThenTheRestLeavingOutReferencesToTheBeginningAndPassingOverRefusedOnes(): void {
    const engine = new RecordingEngine();
    const warmup = new PatternWarmup(engine, [PatternWarmupTests.LANGUAGE, PatternWarmupTests.OTHER], "warm");

    const steps: number = [...warmup.steps(warmup.count)].length;

    Assert.areEqual(5, warmup.rootCount);
    Assert.areEqual(14, warmup.count);
    Assert.areEqual(27, steps);
    Expect.same([...PatternWarmupTests.ROOT, "<", ">", "^(\\s*)-", "(x)\\1", "\\Gb|\\Ac", `\\Gb|\\${STAND_IN}c`, `\\${STAND_IN}b|\\Ac`,
      `\\${STAND_IN}b|\\${STAND_IN}c`, "("], engine.scanned);
  }

  @TestMethod
  public warmsUpToTheCountItIsGivenAndGoesOnFromThereNextTime(): void {
    const engine = new RecordingEngine();
    const warmup = new PatternWarmup(engine, [PatternWarmupTests.LANGUAGE, PatternWarmupTests.OTHER], "warm");

    Array.from(warmup.steps(warmup.rootCount));
    const scannedFirst: readonly string[] = [...engine.scanned];
    Array.from(warmup.steps(warmup.rootCount + 1));

    Expect.same(PatternWarmupTests.ROOT, scannedFirst);
    Expect.same([...PatternWarmupTests.ROOT, "<"], engine.scanned);
  }

  @TestMethod
  public convertsAPatternInOneStepAndRunsItTwiceInTheNext(): void {
    const engine = new RecordingEngine();
    const warmup = new PatternWarmup(engine, [PatternWarmupTests.LANGUAGE, PatternWarmupTests.OTHER], "warm");
    const steps: Generator<void, void, void> = warmup.steps(warmup.count);

    steps.next();
    const scannedAfterConverting: readonly string[] = [...engine.scanned];
    const searchedAfterConverting: readonly string[] = [...engine.searched];
    steps.next();

    Expect.same(["a+"], scannedAfterConverting);
    Expect.same([], searchedAfterConverting);
    Expect.same(["a+"], engine.scanned);
    Expect.same(["a+", "a+"], engine.searched);
  }

  @TestMethod
  public endsOnceStoppedAfterThePatternItIsWarming(): void {
    const engine = new RecordingEngine();
    const warmup = new PatternWarmup(engine, [PatternWarmupTests.LANGUAGE, PatternWarmupTests.OTHER], "warm");
    const steps: Generator<void, void, void> = warmup.steps(warmup.count);

    steps.next();
    warmup.stop();
    const left: number = [...steps].length;

    Assert.areEqual(1, left);
    Expect.same(["a+"], engine.scanned);
    Expect.same(["a+", "a+"], engine.searched);
  }

  @TestMethod
  public warmsNothingFirstWhenNoLanguageHasTheGrammarsName(): void {
    const warmup = new PatternWarmup(new RecordingEngine(), [PatternWarmupTests.LANGUAGE, PatternWarmupTests.OTHER], "none");

    Assert.areEqual(0, warmup.rootCount);
    Assert.areEqual(14, warmup.count);
  }
}
