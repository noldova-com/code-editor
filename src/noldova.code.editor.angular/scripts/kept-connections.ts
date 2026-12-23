/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Server } from "node:http";

import type { IViteDevServer } from "./interfaces/i-vite-dev-server.ts";

export class KeptConnections {
  private static readonly PLUGIN_NAME: string = "noldova-kept-connections";
  private static readonly KEPT_MILLISECONDS: number = 600_000;

  public readonly name: string = KeptConnections.PLUGIN_NAME;
  public readonly configureServer: (server: IViteDevServer) => void = server => {
    if (server.httpServer instanceof Server)
      server.httpServer.keepAliveTimeout = KeptConnections.KEPT_MILLISECONDS;
  };
}
