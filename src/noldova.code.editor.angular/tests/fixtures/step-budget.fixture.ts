/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LargeFileRun } from "./large-file-run.fixture.ts";
import type { StepMeasure } from "./step-measure.fixture.ts";

export class StepBudget {
  private static readonly STEP_BUDGET: number = 50;
  private static readonly FRAME_BUDGET: number = 16;
  private static readonly FIRST_SCREEN_BUDGET: number = 1000;
  private static readonly UNJUDGED: readonly string[] = [LargeFileRun.OPEN, LargeFileRun.CLIPBOARD_WRITE];
  private static readonly FRAMES: readonly string[] = [LargeFileRun.KEYSTROKE_FRAME, LargeFileRun.SCROLL_FRAME, LargeFileRun.HIGHLIGHTED_KEYSTROKE_FRAME,
    LargeFileRun.HIGHLIGHTED_SCROLL_FRAME, LargeFileRun.WRAPPED_KEYSTROKE_FRAME, LargeFileRun.WRAPPED_SCROLL_FRAME, LargeFileRun.FOLDED_SCROLL_FRAME];

  public static overBudget(measures: readonly StepMeasure[], factor: number): readonly string[] {
    return measures.filter(t => StepBudget.isOverBudget(t, factor)).map(t => t.format());
  }

  public static overTotal(measures: readonly StepMeasure[], budget: number, factor: number): readonly string[] {
    return measures.filter(t => StepBudget.isOverTotal(t, budget * factor)).map(t => t.format());
  }

  private static isOverTotal(measure: StepMeasure, limit: number): boolean {
    return measure.milliseconds > limit && measure.cpu.total > limit;
  }

  private static isOverBudget(measure: StepMeasure, factor: number): boolean {
    if (StepBudget.UNJUDGED.includes(measure.name))
      return false;
    if (measure.name === LargeFileRun.FIRST_PAINT)
      return StepBudget.isOverTotal(measure, StepBudget.FIRST_SCREEN_BUDGET * factor);

    const step: number = StepBudget.STEP_BUDGET * factor;

    return measure.longestTask > step && measure.cpu.longestTask > step || StepBudget.FRAMES.includes(measure.name) && measure.milliseconds > StepBudget.FRAME_BUDGET * factor;
  }
}
