/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { isPlatformBrowser } from "@angular/common";
import { DestroyRef, type EnvironmentProviders, inject, Injectable, InjectionToken, makeEnvironmentProviders, PLATFORM_ID } from "@angular/core";
import { type IBackgroundRunner, SlicedRunner } from "@noldova/code.editor";
import { WorkerRunner } from "@noldova/code.editor.angular";

import { Resources } from "../../resources.ts";

@Injectable({ providedIn: "root" })
export class DiffWorker {
  private static readonly start: InjectionToken<(() => Worker) | null> =
    new InjectionToken<(() => Worker) | null>(Resources.workerStartToken, { providedIn: "root", factory: () => null });

  public readonly runner: IBackgroundRunner;

  public constructor() {
    const isBrowser: boolean = isPlatformBrowser(inject(PLATFORM_ID));
    const start: (() => Worker) | null = inject(DiffWorker.start);
    if (!isBrowser || Object.isNull(start)) {
      if (isBrowser)
        console.warn(Resources.workerMissingWarning);
      this.runner = new SlicedRunner();
      return;
    }
    const runner: WorkerRunner = DiffWorker.runnerOf(start());
    inject(DestroyRef).onDestroy(() => runner[Symbol.dispose]());
    this.runner = runner;
  }

  public static provide(start: () => Worker): EnvironmentProviders {
    return makeEnvironmentProviders([{ provide: DiffWorker.start, useValue: start }]);
  }

  public static create(): WorkerRunner {
    return DiffWorker.runnerOf(new Worker(new URL("../workers/diff.worker.ts", import.meta.url), { type: "module" }));
  }

  private static runnerOf(worker: Worker): WorkerRunner {
    worker.addEventListener(Resources.workerError, () => console.warn(Resources.workerFailedWarning), { once: true });
    return new WorkerRunner(worker);
  }
}
