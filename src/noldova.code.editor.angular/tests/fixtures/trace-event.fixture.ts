/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TraceEvent {
  public readonly name: string;
  public readonly phase: string;
  public readonly start: number;
  public readonly cpu: number | null;
  public readonly wall: number | null;
  public readonly pid: number;
  public readonly tid: number;
  public readonly threadTime: number | null;

  public constructor(name: string, phase: string, start: number, cpu: number | null, wall: number | null, pid: number, tid: number, threadTime: number | null = null) {
    this.name = name;
    this.phase = phase;
    this.start = start;
    this.cpu = cpu;
    this.wall = wall;
    this.pid = pid;
    this.tid = tid;
    this.threadTime = threadTime;
  }
}
