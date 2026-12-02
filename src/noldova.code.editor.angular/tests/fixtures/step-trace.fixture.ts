/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cdp } from "vitest/browser";

import { TraceCpu } from "./trace-cpu.fixture.ts";
import { TraceEvent } from "./trace-event.fixture.ts";

interface TraceData {
  readonly value: readonly Record<string, unknown>[];
}

export class StepTrace {
  private static readonly CATEGORIES: string = "toplevel,blink.user_timing";
  private static readonly TASK: string = "ThreadControllerImpl::RunTask";
  private static readonly MARK: string = "nol-step-trace";
  private static readonly START: string = "nol-step-start";
  private static readonly STOP: string = "nol-step-stop";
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

  public markStart(): void {
    StepTrace.mark(StepTrace.START);
  }

  public markStop(): void {
    StepTrace.mark(StepTrace.STOP);
  }

  public async endAsync(): Promise<TraceCpu> {
    return StepTrace.cpuOf(await this.finishAsync());
  }

  public async stopAsync(): Promise<void> {
    await this.finishAsync();
  }

  private async finishAsync(): Promise<readonly TraceEvent[]> {
    StepTrace.mark(StepTrace.MARK);
    const complete: Promise<void> = new Promise<void>(resolve => {
      this.completed = resolve;
    });
    await cdp().send("Tracing.end");
    await complete;
    this.collecting = false;
    this.completed = () => undefined;

    return this.events.splice(0);
  }

  private collect(data: TraceData): void {
    if (!this.collecting)
      return;
    for (const event of data.value) {
      const name: string = String(event["name"]);
      if (name === StepTrace.TASK || name === StepTrace.MARK || name === StepTrace.START || name === StepTrace.STOP)
        this.events.push(new TraceEvent(name, String(event["ph"]), Number(event["ts"]), StepTrace.numberOf(event["tdur"]), StepTrace.numberOf(event["dur"]),
          Number(event["pid"]), Number(event["tid"])));
    }
  }

  private static cpuOf(events: readonly TraceEvent[]): TraceCpu {
    const thread: TraceEvent = StepTrace.markIn(events, StepTrace.MARK);
    const start: TraceEvent = StepTrace.markIn(events, StepTrace.START);
    const stop: TraceEvent = StepTrace.markIn(events, StepTrace.STOP);
    const tasks: readonly TraceEvent[] = events.filter(t => t.name === StepTrace.TASK && t.pid === thread.pid && t.tid === thread.tid && t.phase !== StepTrace.INSTANT
      && t.start <= thread.start);
    const waited: readonly TraceEvent[] = tasks.filter(t => t.start <= stop.start && start.start <= t.start + StepTrace.wallOf(t));

    return new TraceCpu(tasks.reduce((longest, t) => Math.max(longest, StepTrace.timeOf(t)), 0) / StepTrace.MICROSECONDS,
      waited.reduce((total, t) => total + StepTrace.timeOf(t), 0) / StepTrace.MICROSECONDS);
  }

  private static markIn(events: readonly TraceEvent[], name: string): TraceEvent {
    const mark: TraceEvent | undefined = events.find(t => t.name === name);
    if (Object.isUndefined(mark))
      throw new Error(`The trace has no ${name} mark from the page's main thread.`);

    return mark;
  }

  private static mark(name: string): void {
    performance.mark(name);
    performance.clearMarks(name);
  }

  private static timeOf(task: TraceEvent): number {
    const bound: number | null = task.cpu ?? task.wall;
    if (task.phase !== StepTrace.COMPLETE || Object.isNull(bound))
      throw new Error(`A task of the page's main thread has neither its CPU time nor its wall time in the trace, in its phase ${task.phase}.`);

    return bound;
  }

  private static wallOf(task: TraceEvent): number {
    if (Object.isNull(task.wall))
      throw new Error(`A task of the page's main thread has no wall time in the trace, in its phase ${task.phase}.`);

    return task.wall;
  }

  private static numberOf(value: unknown): number | null {
    return Object.isUndefined(value) ? null : Number(value);
  }
}
