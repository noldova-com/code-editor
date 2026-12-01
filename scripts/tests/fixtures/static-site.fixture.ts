/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";

// Serves a built app's folder on a free local port, with each file's script or page type, and records the paths asked for.
export class StaticSite implements AsyncDisposable {
  private static readonly HOST: string = "localhost";
  private static readonly INDEX_FILE: string = "index.html";
  private static readonly NOT_FOUND: number = 404;
  private static readonly OK: number = 200;
  private static readonly TYPES: ReadonlyMap<string, string> = new Map([[".html", "text/html"], [".js", "text/javascript"]]);
  private static readonly OTHER_TYPE: string = "application/octet-stream";

  public readonly requested: string[] = [];
  private readonly folder: string;
  private readonly server: Server;

  private constructor(folder: string, server: Server) {
    this.folder = folder;
    this.server = server;
  }

  public get origin(): string {
    const address: AddressInfo | string | null = this.server.address();
    if (Object.isNull(address) || Object.isString(address))
      throw new Error("The site isn't listening on a port.");
    return `http://${StaticSite.HOST}:${address.port}`;
  }

  public static async startAsync(folder: string): Promise<StaticSite> {
    const server = createServer();
    const site = new StaticSite(folder, server);
    server.on("request", (request: IncomingMessage, response: ServerResponse) => void site.answerAsync(request, response));
    await new Promise<void>(resolve => server.listen(0, StaticSite.HOST, resolve));
    return site;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await new Promise<void>(resolve => this.server.close(() => resolve()));
  }

  private async answerAsync(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const name = new URL(request.url ?? "/", this.origin).pathname;
    this.requested.push(name);
    const file = path.join(this.folder, name === "/" ? StaticSite.INDEX_FILE : name);
    try {
      const body = await readFile(file);
      response.writeHead(StaticSite.OK, { "content-type": StaticSite.TYPES.get(path.extname(file)) ?? StaticSite.OTHER_TYPE });
      response.end(body);
    }
    catch {
      response.writeHead(StaticSite.NOT_FOUND);
      response.end();
    }
  }
}
