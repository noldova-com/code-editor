/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { onTestFinished } from "vitest";

import { TextMeasure } from "../../src/app/models/text-measure.ts";

export class TextProbe {
  public static readonly monospace: string = "monospace";
  public static readonly proportional: string = "sans-serif";

  public static measure(font: string): TextMeasure {
    const probe: HTMLSpanElement = document.createElement("span");
    probe.style.font = `16px ${font}`;
    probe.style.tabSize = "4";
    document.body.append(probe);
    onTestFinished(() => probe.remove());

    return new TextMeasure(probe, probe);
  }

  public static pieces(text: string, starts: readonly number[]): readonly string[] {
    return starts.map((t, i) => text.slice(t, starts[i + 1] ?? text.length));
  }
}
