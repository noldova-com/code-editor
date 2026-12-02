/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LanguageRegistration, PatternScanner, RegexEngine } from "@shikijs/primitive/types";

import "@noldova/context.core";

import { type IBackgroundJob, Required, SlicedRunner } from "@noldova/code.editor";

import type { IPageScheduler } from "../interfaces/i-page-scheduler.js";
import { GrammarRule } from "../models/grammar-rule.js";
import { Resources } from "../resources.js";

// Converts each pattern of a grammar to the engine's regular expression and runs it twice, each time on a new string so the scanner cannot reuse its
// last search, a step at a time, so the lines tokenized find them ready rather than converting and compiling every pattern they need in one long task.
// The patterns come in the order a line reaches them: first those of the grammar's root rules and the rules they include, which a line at the top
// level matches against, then those of the rules one begin deeper, and so on, then those no rule reaches. A pattern that ends on what its rule began
// with, such as `\1` in an end pattern, is left out, since the grammar fills in the reference before it is matched. A pattern holding `\A` or `\G` is
// warmed with each of them also standing in for a character no text holds, as the grammar matches it so where the line or the last match cannot start.
export class PatternWarmup implements IBackgroundJob<number, void> {
  public readonly name: string = Resources.warmupJobName;
  public readonly rootCount: number;
  private readonly engine: RegexEngine;
  private readonly patterns: readonly string[];
  private readonly page: IPageScheduler;
  private next: number = 0;
  private stopped: boolean = false;
  private cancel: () => void = () => undefined;

  public constructor(engine: RegexEngine, languages: readonly LanguageRegistration[], grammar: string, page: IPageScheduler = globalThis) {
    this.engine = engine;
    this.page = page;
    const levels: string[][] = PatternWarmup.levelsOf(languages, languages.find(t => t.name === grammar));
    this.rootCount = PatternWarmup.withVariants(levels.slice(0, 1).flat()).length;
    this.patterns = PatternWarmup.withVariants([...levels.flat(), ...PatternWarmup.patternsOf(languages)]);
  }

  public get count(): number {
    return this.patterns.length;
  }

  // Warms the patterns up to the given count, in slices, each its own task.
  public warmAsync(until: number): Promise<void> {
    return new SlicedRunner().runAsync(this, until);
  }

  // Warms the rest once the page has drawn its next frame, so the screen being drawn goes first: in the page's idle
  // periods, a slice of each for no longer than the period has left, so it gives way to frames and the page's own work; where the page can't tell
  // when it is idle, in slices from the next task. Once stopped, it gives up the wait it is in.
  public async warmRestAsync(): Promise<void> {
    const page: IPageScheduler = this.page;
    const { requestAnimationFrame: requestFrame, cancelAnimationFrame: cancelFrame, requestIdleCallback: requestIdle, cancelIdleCallback: cancelIdle } = page;
    if (!Object.isUndefined(requestFrame) && !Object.isUndefined(cancelFrame) && Object.isNull(await this.waitAsync<number>(resolve => {
      const request: number = requestFrame.call(page, resolve);

      return () => cancelFrame.call(page, request);
    })))
      return;
    if (Object.isUndefined(requestIdle) || Object.isUndefined(cancelIdle)) {
      if (!Object.isNull(await this.waitAsync<boolean>(resolve => {
        const timer: ReturnType<typeof setTimeout> = setTimeout(() => resolve(true));

        return () => clearTimeout(timer);
      })))
        await this.warmAsync(this.count);

      return;
    }

    const steps: Generator<void, void, void> = this.steps(this.count);
    let done: boolean = false;
    while (!done) {
      const deadline: IdleDeadline | null = await this.waitAsync<IdleDeadline>(resolve => {
        const request: number = requestIdle.call(page, resolve);

        return () => cancelIdle.call(page, request);
      });
      if (Object.isNull(deadline))
        return;
      const end: number = this.page.performance.now() + Resources.warmupSliceMilliseconds;
      do
        done = steps.next().done === true;
      while (!done && deadline.timeRemaining() > 0 && this.page.performance.now() < end);
    }
  }

  // Warms the patterns up to the given count, a conversion or a pattern's runs a step, and ends early once stopped.
  public *steps(until: number): Generator<void, void, void> {
    while (this.next < Math.min(until, this.patterns.length) && !this.stopped) {
      const scanner: PatternScanner | null = this.convert(Required.at(this.patterns, this.next));
      if (!Object.isNull(scanner)) {
        yield;
        for (let run: number = 0; run < Resources.warmupRuns; run++)
          scanner.findNextMatchSync(this.engine.createString(Resources.emptyText), 0, Resources.noFindOptions);
      }
      this.next++;
      yield;
    }
  }

  // Stops the warmup after the step it is in, and gives up the wait for its next idle period or task.
  public stop(): void {
    this.stopped = true;
    this.cancel();
  }

  // Waits for what the request asks the page for, or, once stopped, gives the request up and ends with null.
  private waitAsync<T>(request: (resolve: (value: T) => void) => () => void): Promise<T | null> {
    return new Promise<T | null>(resolve => {
      const cancel: () => void = request(resolve);
      this.cancel = () => {
        cancel();
        resolve(null);
      };
    });
  }

  private convert(pattern: string): PatternScanner | null {
    try {
      return this.engine.createScanner([pattern]);
    } catch {
      // The engine refuses this pattern; a line that reaches its rule meets the same refusal, so the warmup goes on to the next one.
      return null;
    }
  }

  private static withVariants(patterns: readonly string[]): string[] {
    return [...new Set(patterns.flatMap(t => [t, PatternWarmup.anchored(t, false, true), PatternWarmup.anchored(t, true, false), PatternWarmup.anchored(t, false, false)]))];
  }

  // The patterns of each level of rules, from the grammar's root rules, each rule once, at the first level that reaches it: a rule's match and begin
  // patterns at its own level, with the rules it includes or groups; its end and while patterns and the rules inside it one level deeper.
  private static levelsOf(languages: readonly LanguageRegistration[], root: LanguageRegistration | undefined): string[][] {
    const levels: string[][] = [];
    const seen: Set<object> = new Set<object>();
    let current: GrammarRule[] = Object.isUndefined(root) ? [] : [new GrammarRule({ patterns: root.patterns }, root)];
    let carried: string[] = [];
    while (current.length > 0 || carried.length > 0) {
      const level: string[] = carried;
      const deeper: GrammarRule[] = [];
      carried = [];
      for (let index: number = 0; index < current.length; index++) {
        const { rule, language } = Required.at(current, index);
        if (!Object.isObject(rule) || seen.has(rule))
          continue;
        seen.add(rule);
        const fields: Map<string, unknown> = new Map<string, unknown>(Object.entries(rule));
        const include: unknown = fields.get(Resources.includeKey);
        if (Object.isString(include))
          current.push(...PatternWarmup.included(include, language, languages, root));
        const inside: GrammarRule[] = PatternWarmup.listOf(fields.get(Resources.patternsKey)).map(t => new GrammarRule(t, language));
        level.push(...PatternWarmup.patternsOf({ match: fields.get(Resources.matchKey), begin: fields.get(Resources.beginKey) }));
        if (Object.isString(fields.get(Resources.beginKey))) {
          carried.push(...PatternWarmup.patternsOf({ end: fields.get(Resources.endKey), while: fields.get(Resources.whileKey) }));
          deeper.push(...inside);
        } else
          current.push(...inside);
      }
      levels.push(level);
      current = deeper;
    }

    return levels;
  }

  // The rule an include names: one of its grammar's repository, its grammar, the root grammar, or another grammar or one of its repository.
  private static included(include: string, language: LanguageRegistration, languages: readonly LanguageRegistration[], root: LanguageRegistration | undefined):
    GrammarRule[] {
    const at: number = include.indexOf(Resources.repositoryMark);
    const scope: string = at < 0 ? include : include.slice(0, at);
    const target: LanguageRegistration | undefined = scope === Resources.emptyText || scope === Resources.selfInclude ? language
      : scope === Resources.baseInclude ? root : languages.find(t => t.scopeName === scope);
    if (Object.isUndefined(target))
      return [];

    return [new GrammarRule(at < 0 ? { patterns: target.patterns } : target.repository?.[include.slice(at + 1)], target)];
  }

  private static listOf(value: unknown): readonly unknown[] {
    return Array.isArray(value) ? value : [];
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

  // The patterns a value and the values within it hold at the pattern keys, leaving out end and while patterns that refer to the beginning.
  private static patternsOf(value: unknown, key: string = Resources.emptyText): string[] {
    if (Object.isString(value))
      return Resources.patternKeys.includes(key) && !(Resources.referringKeys.includes(key) && Resources.backReference.test(value)) ? [value] : [];
    if (!Object.isObject(value))
      return [];

    return Object.entries(value).flatMap(([name, item]: [string, unknown]) => PatternWarmup.patternsOf(item, Array.isArray(value) ? key : name));
  }
}
