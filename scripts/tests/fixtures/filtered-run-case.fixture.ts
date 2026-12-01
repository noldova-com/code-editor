/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// One call of a FilteredRun method: its arguments, null for undefined, and the text its answer prints.
export class FilteredRunCase {
  public readonly arguments: readonly (string | number | boolean | null)[];
  public readonly expected: string;

  public constructor(arguments_: readonly (string | number | boolean | null)[], expected: string) {
    this.arguments = arguments_;
    this.expected = expected;
  }
}
