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
  private static readonly LANGUAGE: LanguageRegistration = {
    name: "warm",
    scopeName: "source.warm",
    patterns: [{ match: "a+" }, { begin: "(['\"])", end: "\\1", patterns: [{ match: "a+" }, { include: "#inner" }] }],
    repository: {
      inner: { begin: "<", end: ">", name: "meta.angle" },
      lines: { begin: "^(\\s*)-", while: "^\\1 ", patterns: [{ match: "(x)\\1" }] },
      anchored: { match: "\\Gb|\\Ac" },
      broken: { match: "(" }
    }
  };

  @TestMethod
  public warmsEachPatternAndItsAnchorVariantsLeavingOutEndAndWhilePatternsThatReferToTheBeginningAndPassingOverOnesTheEngineRefuses(): void {
    const engine = new RecordingEngine();
    const warmup = new PatternWarmup(engine, [PatternWarmupTests.LANGUAGE]);

    const hasMore: boolean = warmup.advance(() => true);
    const againHasMore: boolean = warmup.advance(() => true);

    Assert.areEqual(11, warmup.count);
    Assert.areEqual(false, hasMore);
    Assert.areEqual(false, againHasMore);
    Expect.same(["a+", "(['\"])", "<", ">", "^(\\s*)-", "(x)\\1", "\\Gb|\\Ac", `\\Gb|\\${STAND_IN}c`, `\\${STAND_IN}b|\\Ac`, `\\${STAND_IN}b|\\${STAND_IN}c`, "("],
      engine.scanned);
  }

  @TestMethod
  public warmsOnlyThePatternsItsEngineHasNotWarmedYet(): void {
    const engine = new RecordingEngine();
    const first = new PatternWarmup(engine, [PatternWarmupTests.LANGUAGE]);
    first.advance(() => false);
    const afterConverting = new PatternWarmup(engine, [PatternWarmupTests.LANGUAGE]);
    first.advance(() => false);
    const afterRunning = new PatternWarmup(engine, [PatternWarmupTests.LANGUAGE]);
    first.advance(() => true);
    const afterAll = new PatternWarmup(engine, [PatternWarmupTests.LANGUAGE]);
    const otherEngine = new PatternWarmup(new RecordingEngine(), [PatternWarmupTests.LANGUAGE]);

    Assert.areEqual(11, afterConverting.count);
    Assert.areEqual(10, afterRunning.count);
    Assert.areEqual(0, afterAll.count);
    Assert.areEqual(false, afterAll.advance(() => true));
    Assert.areEqual(11, otherEngine.count);
  }

  @TestMethod
  public convertsAPatternInOneStepAndRunsItTwiceInTheNext(): void {
    const engine = new RecordingEngine();
    const warmup = new PatternWarmup(engine, [PatternWarmupTests.LANGUAGE]);

    const convertedHasMore: boolean = warmup.advance(() => false);
    const scannedAfterConverting: readonly string[] = [...engine.scanned];
    const searchedAfterConverting: readonly string[] = [...engine.searched];
    const ranHasMore: boolean = warmup.advance(() => false);
    const scannedAfterRunning: readonly string[] = [...engine.scanned];

    Assert.areEqual(true, convertedHasMore);
    Expect.same(["a+"], scannedAfterConverting);
    Expect.same([], searchedAfterConverting);
    Assert.areEqual(true, ranHasMore);
    Expect.same(["a+"], scannedAfterRunning);
    Expect.same(["a+", "a+"], engine.searched);
  }
}
