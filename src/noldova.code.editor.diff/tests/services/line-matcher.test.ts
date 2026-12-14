/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { TextDocument, TextEdit, TextRange } from "@noldova/code.editor";
import { DefaultDiffAlgorithm, DocumentDiff, LineDiffInput, LineDiffJob } from "@noldova/code.editor.diff";
import { type IReadOnlyList, List } from "@noldova/context.collections";

import { DrivenSteps } from "../fixtures/driven-steps.fixture.js";
import { Expect } from "../support/expect.js";

@TestClass
export class LineMatcherTests {
  @TestMethod
  public async linesUpTheUnchangedLoopOfAFunctionRewrittenAroundIt(): Promise<void> {
    const loop: string = "  for (const item of items) {\n    total += item.size;\n    count++;\n  }";

    Expect.same(["0-2>0-5", "6-6>9-10 6-7>10-11"], await LineMatcherTests.sectionsAsync(
      `function a(items) {\n  const total = 0;\n${loop}\n  return total;\n}`,
      `async function b(source) {\n  const items = await source.read();\n  if (items.length === 0) {\n    return 0;\n  }\n${loop}\n  log(total);\n  return total / count;\n}`));
  }

  @TestMethod
  public async linesUpTheLinesOfAChangeThatShareMoreThanHalfOfTheirWords(): Promise<void> {
    Expect.same(["0-0>0-2 0-1>2-3 1-2>3-4 2-3>4-5"], await LineMatcherTests.sectionsAsync(
      "const name = read(a);\nconst size = measure(name);\nuse(name, size);",
      "log(\"start\");\nflush();\nconst name = await read(a);\nconst size = measure(name, 1);\nuse(name, size, 2);"));
    Expect.same(["0-1>0-1 1-3>1-2"], await LineMatcherTests.sectionsAsync("one(a, b);\ntwo(c, d);\ngone();", "one(a, x);\ntwo(c, d, e);"));
    Expect.same(["0-1>0-2"], await LineMatcherTests.sectionsAsync("if (a) {", "while (b) {\nif (c) {"));
  }

  @TestMethod
  public async keepsALineMovedWithinABlockRemovedAndAdded(): Promise<void> {
    Expect.same(["1-2>1-1", "4-4>3-4"], await LineMatcherTests.sectionsAsync("start();\nopen(file);\nread(file);\ncheck(file);\nstop();", "start();\nread(file);\ncheck(file);\nopen(file);\nstop();"));
  }

  @TestMethod
  public async joinsTwoReplacedBlocksThatOnlyAFewCharactersKeepApart(): Promise<void> {
    Expect.same(["0-6>0-7"], await LineMatcherTests.sectionsAsync("if (a) {\n  one();\n}\n\ntwo();\nthree();", "while (b) {\n  four();\n  five();\n}\n\nsix();\nseven();"));
    Expect.same(["0-1>0-1", "2-3>2-3"], await LineMatcherTests.sectionsAsync("one();\n}\ntwo();", "four();\n}\nfive();"));
    Expect.same(["0-2>0-2", "3-5>3-5"], await LineMatcherTests.sectionsAsync("one();\ntwo();\nkept();\nthree();\nfour();", "five();\nsix();\nkept();\nseven();\neight();"));
    Expect.same(["0-0>0-4", "1-1>5-9"], await LineMatcherTests.sectionsAsync("}", "a();\nb();\nc();\nd();\n}\ne();\nf();\ng();\nh();"));
  }

  @TestMethod
  public stepsThroughAChangeLineByLineAndLeavesOneOfTooManyLinesWhole(): void {
    const lines = (count: number, suffix: string): readonly string[] => Array.from({ length: count }, (_, i) => `same words ${i}${suffix}`);
    const small: DrivenSteps = new DrivenSteps(new LineDiffJob(new DefaultDiffAlgorithm()).steps(new LineDiffInput(lines(200, ""), lines(200, "x"))));
    const large: DrivenSteps = new DrivenSteps(new LineDiffJob(new DefaultDiffAlgorithm()).steps(new LineDiffInput(lines(200, ""), lines(201, "x"))));

    Expect.same([202, 800], [small.count, small.output.length]);
    Expect.same([2, 4], [large.count, large.output.length]);
  }

  @TestMethod
  public async keepsAChangesLinesLinedUpWhileAnEditWaitsForItsDiff(): Promise<void> {
    using diff = new DocumentDiff(TextDocument.fromText("const name = read(a);\nuse(name, size);"),
      TextDocument.fromText("log();\nconst name = await read(a);\nuse(name, size, 2);"));
    await diff.settledAsync();
    const before: readonly string[] = LineMatcherTests.sectionsOf(diff);
    diff.modified.apply(LineMatcherTests.typing(1));

    Assert.isTrue(diff.pending);
    Expect.same(["0-0>0-1 0-1>1-2 1-2>2-3"], before);
    Expect.same(before, LineMatcherTests.sectionsOf(diff));
  }

  private static typing(line: number): IReadOnlyList<TextEdit> {
    return new List([new TextEdit(TextRange.of(line, 0, line, 0), "x")]);
  }

  private static async sectionsAsync(original: string, modified: string): Promise<readonly string[]> {
    using diff = new DocumentDiff(TextDocument.fromText(original), TextDocument.fromText(modified));
    await diff.settledAsync();

    return LineMatcherTests.sectionsOf(diff);
  }

  private static sectionsOf(diff: DocumentDiff): readonly string[] {
    return diff.changes
      .select(t => t.sections.select(s => `${s.originalStart}-${s.originalEnd}>${s.modifiedStart}-${s.modifiedEnd}`).toArray().join(" "))
      .toArray();
  }
}
