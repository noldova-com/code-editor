/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestClass, TestMethod } from "@noldova/context.testing";

import { TextDocument } from "@noldova/code.editor";
import type { TextRange } from "@noldova/code.editor";
import { DocumentDiff } from "@noldova/code.editor.diff";
import type { ChangeRanges } from "@noldova/code.editor.diff";
import type { IReadOnlyList } from "@noldova/context.collections";

import { Expect } from "../support/expect.js";

@TestClass
export class TokenDiffTests {
  @TestMethod
  public async marksExactlyTheRenamedWordOnEachSide(): Promise<void> {
    Expect.same(["countedTypes > list"], await TokenDiffTests.changedAsync("for (const type of countedTypes)", "for (const type of list)"));
    Expect.same(["bar2 | é1 > bar3 | é2"], await TokenDiffTests.changedAsync("foo(bar2) + $a_b(é1)", "foo(bar3) + $a_b(é2)"));
  }

  @TestMethod
  public async marksNothingInsideALineForItsIndentationOrTheSpacesBetweenItsWords(): Promise<void> {
    Expect.same(["two > three"], await TokenDiffTests.changedAsync("  call(one, two);", "\t\t  call(one,   three);"));
    Expect.same([" > "], await TokenDiffTests.changedAsync("a = b;", "    a  =  b;"));
  }

  @TestMethod
  public async marksChangedWordsWithNothingOneSpaceOrOneSignBetweenThemOnceAndOthersApart(): Promise<void> {
    Expect.same(["old name > new title"], await TokenDiffTests.changedAsync("this.set(a, old name, b);", "this.set(a, new title, b);"));
    Expect.same(["one.two > three.four"], await TokenDiffTests.changedAsync("this.set(a, one.two, b);", "this.set(a, three.four, b);"));
    Expect.same([" > , c"], await TokenDiffTests.changedAsync("call(a, b);", "call(a, b, c);"));
    Expect.same(["one | two > three | four"], await TokenDiffTests.changedAsync("this.set(a, one  two, b);", "this.set(a, three  four, b);"));
    Expect.same(["( | ) > [ | ]"], await TokenDiffTests.changedAsync("const a = call(x) + 1;", "const a = call[x] + 1;"));
  }

  @TestMethod
  public async marksNothingInALineWithMoreThanHalfOfItsWordsAndSignsChanged(): Promise<void> {
    Expect.same(["bar > qux"], await TokenDiffTests.changedAsync("foo bar", "foo qux"));
    Expect.same([" > "], await TokenDiffTests.changedAsync("foo bar baz", "foo one two"));
    Expect.same(["b > c"], await TokenDiffTests.changedAsync("return b;", "return c;\nthrow new Error(name)"));
  }

  @TestMethod
  public async marksAnEmojiOfSeveralCharactersWhole(): Promise<void> {
    Expect.same(["\u{1F44D}\u{1F3FB} > \u{1F44D}\u{1F3FD}"], await TokenDiffTests.changedAsync("send(a, \u{1F44D}\u{1F3FB});", "send(a, \u{1F44D}\u{1F3FD});"));
    Expect.same(["\u2764 > \u2764\uFE0F"], await TokenDiffTests.changedAsync("send(a, \u2764);", "send(a, \u2764\uFE0F);"));
    Expect.same(["\u{1F469}\u200D\u{1F4BB} > \u{1F469}\u200D\u{1F52C}"],
      await TokenDiffTests.changedAsync("send(a, \u{1F469}\u200D\u{1F4BB});", "send(a, \u{1F469}\u200D\u{1F52C});"));
  }

  @TestMethod
  public async joinsTwoChangedWordsAcrossOneEmojiOfSeveralCharactersAndNotAcrossTwo(): Promise<void> {
    for (const emoji of ["\u{1F44D}", "\u{1F44D}\u{1F3FD}", "\u2764\uFE0F", "\u{1F1EB}\u{1F1F7}", "\u{1F469}\u200D\u{1F4BB}"]) {
      Expect.same([`ab${emoji}cd > ef${emoji}gh`], await TokenDiffTests.changedAsync(`send(ab${emoji}cd);`, `send(ef${emoji}gh);`));
      Expect.same(["ab | cd > ef | gh"], await TokenDiffTests.changedAsync(`send(ab${emoji}${emoji}cd);`, `send(ef${emoji}${emoji}gh);`));
    }
  }

  @TestMethod
  public async marksOnlyTheChangedWordOfATextWithoutSpacesBetweenItsWords(): Promise<void> {
    Expect.same(["保存 > 削除"], await TokenDiffTests.changedAsync("ファイルを保存する", "ファイルを削除する"));
    Expect.same(["保存 > 删除"], await TokenDiffTests.changedAsync("无法保存这个文件", "无法删除这个文件"));
    Expect.same(["แมว > หมา"], await TokenDiffTests.changedAsync("ฉันรักแมวมาก", "ฉันรักหมามาก"));
  }

  private static async changedAsync(original: string, modified: string): Promise<readonly string[]> {
    using diff = new DocumentDiff(TextDocument.fromText(original), TextDocument.fromText(modified));
    diff.showsWhitespaceChanges = true;
    await diff.settledAsync();

    return diff.changes.select(t => {
      const ranges: ChangeRanges = diff.rangesOf(t);

      return `${TokenDiffTests.textsIn(diff.original, ranges.original)} > ${TokenDiffTests.textsIn(diff.modified, ranges.modified)}`;
    }).toArray();
  }

  private static textsIn(document: TextDocument, ranges: IReadOnlyList<TextRange>): string {
    return ranges.select(t => document.lineText(t.start.line).slice(t.start.column, t.end.column)).toArray().join(" | ");
  }
}
