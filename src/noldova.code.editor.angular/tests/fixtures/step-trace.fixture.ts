/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { inject } from "vitest";
import { cdp, commands } from "vitest/browser";

declare module "vitest" {
  export interface ProvidedContext {
    perfResultsFolder: string;
  }
}

interface TraceEvent {
  readonly name: string;
  readonly ph: string;
  readonly ts: number;
  readonly dur: number;
  readonly pid: number;
  readonly tid: number;
}

interface TraceData {
  readonly value: readonly Record<string, string>[];
}

export class StepTrace {
  private static readonly CATEGORIES: string = "toplevel,devtools.timeline,disabled-by-default-devtools.timeline,v8,v8.execute,disabled-by-default-v8.gc,blink.user_timing";
  private static readonly TASK: string = "RunTask";
  private static readonly SHOWN: number = 15;
  private readonly events: TraceEvent[] = [];
  private readonly raw: Record<string, string>[] = [];
  private collecting: boolean = true;
  private completed: () => void = () => undefined;
  private readonly collect: (data: TraceData) => void = data => {
    if (!this.collecting)
      return;
    for (const event of data.value) {
      this.raw.push(event);
      this.events.push({ name: String(event["name"]), ph: String(event["ph"]), ts: Number(event["ts"]), dur: Number(event["dur"] ?? 0), pid: Number(event["pid"]), tid: Number(event["tid"]) });
    }
  };

  public static async startAsync(): Promise<StepTrace> {
    const trace: StepTrace = new StepTrace();
    cdp().on("Tracing.dataCollected", trace.collect);
    cdp().on("Tracing.tracingComplete", () => trace.completed());
    await cdp().send("Tracing.start", { categories: StepTrace.CATEGORIES, transferMode: "ReportEvents" });

    return trace;
  }

  public async endAsync(): Promise<void> {
    const complete: Promise<void> = new Promise<void>(resolve => {
      this.completed = resolve;
    });
    await cdp().send("Tracing.end");
    await complete;
    this.collecting = false;
  }

  public longestTask(): number {
    return Math.max(0, ...this.events.filter(t => t.name === StepTrace.TASK).map(t => t.dur / 1000));
  }

  public release(): void {
    this.events.length = 0;
    this.raw.length = 0;
  }

  public async keepAsync(name: string, longerThan: number): Promise<void> {
    const tasks: readonly TraceEvent[] = this.events.filter(t => t.name === StepTrace.TASK && t.dur > longerThan * 1000);
    const lines: string[] = [`TRACE ${name}: ${tasks.length} tasks over ${longerThan} ms, ${this.events.length} events`];
    for (const task of tasks) {
      const end: number = task.ts + task.dur;
      const inside: readonly TraceEvent[] = this.events.filter(t => t.pid === task.pid && t.tid === task.tid && t !== task && t.ts >= task.ts && t.ts <= end);
      const totals: Map<string, number> = new Map<string, number>();
      for (const event of inside)
        totals.set(event.name, (totals.get(event.name) ?? 0) + event.dur);
      const top: string = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, StepTrace.SHOWN).map(([event, micro]) => `${event} ${(micro / 1000).toFixed(1)}`).join(", ");
      lines.push(`TRACE task ${(task.dur / 1000).toFixed(1)} ms: ${top}`);
    }
    console.log(lines.join("\n"));
    await commands.writeFile(`${inject("perfResultsFolder")}/trace-${name.replaceAll(" ", "-")}-${Date.now()}.json`, JSON.stringify({ traceEvents: this.raw }));
  }
}
