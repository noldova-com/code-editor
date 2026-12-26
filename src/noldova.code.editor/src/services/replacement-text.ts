/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";
import { Required } from "./required.js";

// Fills a match into a replacement as String.prototype.replace does, without copying the match's line for each match in it. Only an expression
// with a named group takes $<…> for one; without any, that is text, and what is in it is filled in.
export class ReplacementText {
  public static of(match: RegExpExecArray, replacement: string): string {
    const groups: Readonly<Record<string, string | undefined>> | undefined = match.groups;
    if (Object.isUndefined(groups))
      return replacement.replace(Resources.replacementPattern, t => ReplacementText.partOf(match, t));

    return replacement.replace(Resources.namedReplacementPattern, t => t.startsWith(Resources.replacementOfName)
      ? groups[t.slice(Resources.replacementOfName.length, -1)] ?? String.empty
      : ReplacementText.partOf(match, t));
  }

  private static partOf(match: RegExpExecArray, part: string): string {
    switch (part) {
      case Resources.replacementOfSign:
        return Resources.replacementSign;
      case Resources.replacementOfMatch:
        return Required.at(match, 0);
      case Resources.replacementOfTextBefore:
        return match.input.slice(0, match.index);
      case Resources.replacementOfTextAfter:
        return match.input.slice(match.index + Required.at(match, 0).length);
      default:
        return ReplacementText.numberedOf(match, part);
    }
  }

  private static numberedOf(match: RegExpExecArray, part: string): string {
    const digits: string = part.slice(Resources.replacementSign.length);
    const used: string = Number(digits) < match.length ? digits : digits.slice(0, 1);
    const group: number = Number(used);

    return group > 0 && group < match.length ? (match[group] ?? String.empty) + digits.slice(used.length) : part;
  }
}
