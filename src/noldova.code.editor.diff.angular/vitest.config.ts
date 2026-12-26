/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { fileURLToPath } from "node:url";

import { ShortScreenshotNames } from "@noldova/ui.components.angular/testing/node";
import { defineConfig } from "vitest/config";

import { ClassMetadataCoverage } from "../noldova.code.editor.angular/scripts/class-metadata-coverage.ts";
import { KeptConnections } from "../noldova.code.editor.angular/scripts/kept-connections.ts";
import { NodeDelays } from "../noldova.code.editor.angular/scripts/node-delays.ts";
import { RunningTests } from "../noldova.code.editor.angular/scripts/running-tests.ts";
import { TestHangGuard } from "../noldova.code.editor.angular/scripts/test-hang-guard.ts";

const cacheDir = fileURLToPath(new URL("../../node_modules/.vite", import.meta.url));
const workerFile = /^(?:\/[^?]*)?(\/worker-[\w-]+\.js)\?worker_file&type=module$/u;
const runningTests = new RunningTests(new NodeDelays());

export default defineConfig({
  plugins: [
    new ClassMetadataCoverage(),
    new KeptConnections(),
    new TestHangGuard(),
    { name: "noldova:cache-dir", config: { order: "pre", handler: () => ({ cacheDir }) } },
    {
      name: "noldova:worker-files",
      configureServer: server => {
        server.middlewares.use((request, _response, next) => {
          request.url = request.url?.replace(workerFile, "$1");
          next();
        });
      }
    }
  ],
  optimizeDeps: {
    include: ["@noldova/context.core", "@noldova/context.exceptions", "@noldova/context.collections", "@noldova/context.threading"]
  },
  server: {
    fs: {
      allow: [fileURLToPath(new URL("../..", import.meta.url))]
    }
  },
  test: {
    browser: {
      commands: {
        noldovaTestStarted: runningTests.started,
        noldovaTestEnded: runningTests.ended,
        __vitest_screenshot: new ShortScreenshotNames().screenshot
      }
    },
    provide: {
      perfResultsFolder: fileURLToPath(new URL("../../_build/perf", import.meta.url))
    },
    attachmentsDir: fileURLToPath(new URL("../../_build/code-editor-diff-angular/attachments", import.meta.url)),
    coverage: {
      reportsDirectory: fileURLToPath(new URL("../../_build/code-editor-diff-angular-coverage", import.meta.url))
    }
  }
});
