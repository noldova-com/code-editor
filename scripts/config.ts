/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// npm run build imports this before its npm ci installs @noldova/context.core, so it writes its type checks out.
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import CommandFailedException from "./command-failed.exception.ts";
import PackageInfo from "./package-info.ts";

export default class Config {
  private static readonly VERSION_FIELD: "version" = "version";
  private static readonly VERSION_FILE_ENCODING: BufferEncoding = "utf8";
  private static readonly VERSION_FILE_PATH: string = fileURLToPath(new URL("../version.json", import.meta.url));
  private static readonly VERSION_PATTERN: RegExp = /^(?<major>0|[1-9]\d*)\.(?<minor>0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u;

  public static readonly VERSION: string = Config.readVersion();
  public static readonly UPPER_BOUND: string = Config.upperBound(Config.VERSION);
  public static readonly BUILD_FOLDER: string = "_build/node";
  public static readonly COVERAGE_FOLDER: string = "_build/coverage";
  public static readonly TEST_RESULTS_FILE: string = `${Config.BUILD_FOLDER}/test-results.json`;
  public static readonly PACKAGES_FOLDER: string = "_packages";

  public static readonly PACKAGES_INFO: readonly PackageInfo[] = [
    new PackageInfo("noldova.code.editor", "noldova.code.editor", "@noldova/code.editor"),
    new PackageInfo("noldova.code.editor.textmate", "noldova.code.editor.textmate", "@noldova/code.editor.textmate"),
    new PackageInfo("noldova.code.editor.diff", "noldova.code.editor.diff", "@noldova/code.editor.diff"),
    new PackageInfo("noldova.code.editor.merge", "noldova.code.editor.merge", "@noldova/code.editor.merge"),
    new PackageInfo("noldova.code.editor.angular", "noldova.code.editor.angular", "@noldova/code.editor.angular"),
    new PackageInfo("noldova.code.editor.diff.angular", "noldova.code.editor.diff.angular", "@noldova/code.editor.diff.angular"),
    new PackageInfo("noldova.code.editor.merge.angular", "noldova.code.editor.merge.angular", "@noldova/code.editor.merge.angular"),
  ];

  private static readVersion(): string {
    const manifest: unknown = JSON.parse(fs.readFileSync(Config.VERSION_FILE_PATH, Config.VERSION_FILE_ENCODING));
    const version: unknown = typeof manifest === "object" && manifest !== null && Config.VERSION_FIELD in manifest ? manifest[Config.VERSION_FIELD] : undefined;
    if (typeof version !== "string")
      throw new CommandFailedException(Config.versionMissing());

    return version;
  }

  private static upperBound(version: string): string {
    const groups = Config.VERSION_PATTERN.exec(version)?.groups;
    if (groups?.["major"] === undefined || groups["minor"] === undefined)
      throw new CommandFailedException(Config.versionInvalid(version));

    const major = Number(groups["major"]);
    return major === 0 ? `0.${Number(groups["minor"]) + 1}.0` : `${major + 1}.0.0`;
  }

  private static versionInvalid(version: string): string {
    return `${Config.VERSION_FILE_PATH} holds "${version}", not a version of three numbers such as 0.0.4.`;
  }

  private static versionMissing(): string {
    return `${Config.VERSION_FILE_PATH} must hold the version as a string in "${Config.VERSION_FIELD}".`;
  }
}
