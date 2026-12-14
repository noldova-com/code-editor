/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CommandPage {
  public readonly asked: string[] = [];
  private readonly answerAsync: () => Promise<unknown>;

  public constructor(answerAsync: () => Promise<unknown>) {
    this.answerAsync = answerAsync;
  }

  public evaluate(expression: string): Promise<unknown> {
    this.asked.push(expression);

    return this.answerAsync();
  }
}
