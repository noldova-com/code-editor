/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ScrollKeys {
  private static readonly MAC: boolean = navigator.platform.startsWith("Mac");

  public static readonly lineUp: string = ScrollKeys.MAC ? "{Control>}{PageUp}{/Control}" : "{Control>}{ArrowUp}{/Control}";
  public static readonly lineDown: string = ScrollKeys.MAC ? "{Control>}{PageDown}{/Control}" : "{Control>}{ArrowDown}{/Control}";
  public static readonly pageUp: string = ScrollKeys.MAC ? "{Meta>}{PageUp}{/Meta}" : "{Alt>}{PageUp}{/Alt}";
  public static readonly pageDown: string = ScrollKeys.MAC ? "{Meta>}{PageDown}{/Meta}" : "{Alt>}{PageDown}{/Alt}";

  // One repeat of the held key that scrolls down by a line.
  public static hold(input: HTMLElement): void {
    const key: string = ScrollKeys.MAC ? "PageDown" : "ArrowDown";
    input.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, ctrlKey: true, repeat: true, bubbles: true, cancelable: true }));
  }
}
