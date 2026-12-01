/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LanguageRegistration, PatternScanner, RegexEngine } from "@shikijs/primitive/types";

import "@noldova/context.core";

import { Required } from "@noldova/code.editor";

import { Resources } from "../resources.js";

// Converts each pattern of a grammar to the engine's regular expression and runs it twice, each time on a new string so the scanner cannot reuse its
// last search, a slice at a time, so the first lines tokenized find them ready rather than converting and compiling every pattern they need in one
// long task. A pattern that ends on what its rule began with, such as `\1` in an end pattern, is left out, since the grammar fills in the reference
// before it is matched. A pattern holding `\A` or `\G` is warmed with each of them also standing in for a character no text holds, as the grammar
// matches it so where the line or the last match cannot start.
export class PatternWarmup {
  // The patterns each engine has warmed, so a later tokenizer on the same engine, such as a highlighter's next one, warms only what is new to it.
  private static readonly WARMED_BY: WeakMap<RegexEngine, Set<string>> = new WeakMap<RegexEngine, Set<string>>();
  private readonly engine: RegexEngine;
  private readonly warmed: Set<string>;
  private readonly patterns: readonly string[];
  private next: number = 0;
  private scanner: PatternScanner | null = null;

  public constructor(engine: RegexEngine, languages: readonly LanguageRegistration[]) {
    this.engine = engine;
    this.warmed = PatternWarmup.WARMED_BY.get(engine) ?? new Set<string>();
    PatternWarmup.WARMED_BY.set(engine, this.warmed);
    this.patterns = [...new Set(PatternWarmup.patternsOf(languages).flatMap(t => [t, PatternWarmup.anchored(t, false, true), PatternWarmup.anchored(t, true, false),
      PatternWarmup.anchored(t, false, false)]))].filter(t => !this.warmed.has(t));
  }

  public get count(): number {
    return this.patterns.length;
  }

  public advance(hasTime: () => boolean): boolean {
    while (this.next < this.patterns.length) {
      this.step();
      if (!hasTime())
        break;
    }

    return this.next < this.patterns.length;
  }

  public async runAsync(): Promise<void> {
    while (this.advance(PatternWarmup.sliceFrom(performance.now())))
      await PatternWarmup.nextTaskAsync();
  }

  // Converting a pattern and its first run are each a step of their own, since each alone can take a large part of a task's time.
  private step(): void {
    if (Object.isNull(this.scanner))
      this.scanner = this.convert(Required.at(this.patterns, this.next));
    else
      this.run(this.scanner);

    if (Object.isNull(this.scanner))
      this.warmed.add(Required.at(this.patterns, this.next++));
  }

  private convert(pattern: string): PatternScanner | null {
    try {
      return this.engine.createScanner([pattern]);
    } catch {
      // The engine refuses this pattern; a line that reaches its rule meets the same refusal, so the warmup goes on to the next one.
      return null;
    }
  }

  private run(scanner: PatternScanner): void {
    this.scanner = null;
    for (let run: number = 0; run < Resources.warmupRuns; run++)
      scanner.findNextMatchSync(this.engine.createString(Resources.emptyText), 0, Resources.noFindOptions);
  }

  private static sliceFrom(start: number): () => boolean {
    return () => performance.now() - start < Resources.warmupSliceMilliseconds;
  }

  private static nextTaskAsync(): Promise<void> {
    const channel: MessageChannel = new MessageChannel();
    const done: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    channel.port1.onmessage = (): void => {
      channel.port1.close();
      done.resolve();
    };
    channel.port2.postMessage(null);

    return done.promise;
  }

  private static anchored(pattern: string, keepStart: boolean, keepLast: boolean): string {
    let result: string = Resources.emptyText;
    for (let index: number = 0; index < pattern.length; index++) {
      const character: string = pattern.charAt(index);
      result += character;
      if (character === Resources.escape && index + 1 < pattern.length) {
        const next: string = pattern.charAt(++index);
        result += next === Resources.startAnchor && !keepStart || next === Resources.lastMatchAnchor && !keepLast ? Resources.anchorStandIn : next;
      }
    }

    return result;
  }

  private static patternsOf(value: unknown, key: string = Resources.emptyText): string[] {
    if (typeof value === "string")
      return Resources.patternKeys.includes(key) && !(Resources.referringKeys.includes(key) && Resources.backReference.test(value)) ? [value] : [];
    if (typeof value !== "object" || Object.isNull(value))
      return [];

    return Object.entries(value).flatMap(([name, item]: [string, unknown]) => PatternWarmup.patternsOf(item, Array.isArray(value) ? key : name));
  }
}
