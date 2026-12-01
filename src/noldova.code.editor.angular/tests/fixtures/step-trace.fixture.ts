/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cdp } from "vitest/browser";

interface TraceEvent {
  readonly name: string;
  readonly cpu: number;
  readonly pid: number;
  readonly tid: number;
}

interface TraceData {
  readonly value: readonly Record<string, unknown>[];
}

export class StepTrace {
  private static readonly CATEGORIES: string = "toplevel,blink.user_timing";
  private static readonly TASK: string = "ThreadControllerImpl::RunTask";
  private static readonly MARK: string = "nol-step-trace";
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
    const longest: number = this.longestTaskCpu();
    this.events.length = 0;

    return longest;
  }

  private collect(data: TraceData): void {
    if (!this.collecting)
      return;
    for (const event of data.value)
      this.events.push({ name: String(event["name"]), cpu: Number(event["tdur"] ?? event["dur"] ?? 0), pid: Number(event["pid"]), tid: Number(event["tid"]) });
  }

  private longestTaskCpu(): number {
    const thread: TraceEvent | undefined = this.events.find(t => t.name === StepTrace.MARK);
    if (Object.isUndefined(thread))
      throw new Error("The trace has no mark from the page's main thread.");

    return this.events.filter(t => t.name === StepTrace.TASK && t.pid === thread.pid && t.tid === thread.tid)
      .reduce((longest, t) => Math.max(longest, t.cpu), 0) / StepTrace.MICROSECONDS;
  }
}
