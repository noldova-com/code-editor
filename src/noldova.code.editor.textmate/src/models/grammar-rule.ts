/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LanguageRegistration } from "@shikijs/primitive/types";

// A rule as the grammar holds it, with the grammar it belongs to, which its includes are read against.
export class GrammarRule {
  public readonly rule: unknown;
  public readonly language: LanguageRegistration;

  public constructor(rule: unknown, language: LanguageRegistration) {
    this.rule = rule;
    this.language = language;
  }
}
