/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cdp } from "vitest/browser";

import { TraceEvent } from "./trace-event.fixture.ts";

interface TraceData {
  readonly value: readonly Record<string, unknown>[];
}

export class StepTrace {
  private static readonly CATEGORIES: string = "toplevel,blink.user_timing";
  private static readonly TASK: string = "ThreadControllerImpl::RunTask";
  private static readonly MARK: string = "nol-step-trace";
  private static readonly COMPLETE: string = "X";
  private static readonly INSTANT: string = "I";
  private static readonly MICROSECONDS: number = 1000;
  private readonly events: TraceEvent[] = [];
  private collecting: boolean = true;
  private completed: () => void = () => undefined;

  public static async startAsync(): Promise<StepTrace> {
    const trace: StepTrace = new StepTrace();
    cdp().on("Tracing.dataCollected", (data: TraceData) => trace.collect(data));
    cdp().on("Tracing.tracingComplete", () => trace.completed());
    await cdp().send("Tracing.start", { categories: StepTrace.CATEGORIES, transferMode: "ReportEvents" });

    return trace;
  }

  public async endAsync(): Promise<number> {
    performance.mark(StepTrace.MARK);
    performance.clearMarks(StepTrace.MARK);
    const complete: Promise<void> = new Promise<void>(resolve => {
      this.completed = resolve;
    });
    await cdp().send("Tracing.end");
    await complete;
    this.collecting = false;
    this.completed = () => undefined;

    return StepTrace.longestTaskCpu(this.events.splice(0));
  }

  private collect(data: TraceData): void {
    if (!this.collecting)
      return;
    for (const event of data.value) {
      const name: string = String(event["name"]);
      if (name === StepTrace.TASK || name === StepTrace.MARK)
        this.events.push(new TraceEvent(name, String(event["ph"]), Number(event["ts"]), StepTrace.numberOf(event["tdur"]), StepTrace.numberOf(event["dur"]),
          Number(event["pid"]), Number(event["tid"])));
    }
  }

  private static longestTaskCpu(events: readonly TraceEvent[]): number {
    const thread: TraceEvent | undefined = events.find(t => t.name === StepTrace.MARK);
    if (Object.isUndefined(thread))
      throw new Error("The trace has no mark from the page's main thread.");

    return events.filter(t => t.name === StepTrace.TASK && t.pid === thread.pid && t.tid === thread.tid && t.phase !== StepTrace.INSTANT && t.start <= thread.start)
      .reduce((longest, t) => Math.max(longest, StepTrace.cpuOf(t)), 0) / StepTrace.MICROSECONDS;
  }

  private static cpuOf(task: TraceEvent): number {
    const bound: number | null = task.cpu ?? task.wall;
    if (task.phase !== StepTrace.COMPLETE || Object.isNull(bound))
      throw new Error(`A task of the page's main thread has neither its CPU time nor its wall time in the trace, in its phase ${task.phase}.`);

    return bound;
  }

  private static numberOf(value: unknown): number | null {
    return Object.isUndefined(value) ? null : Number(value);
  }
}
