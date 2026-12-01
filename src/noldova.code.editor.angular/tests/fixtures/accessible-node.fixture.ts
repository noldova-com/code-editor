/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { cdp } from "vitest/browser";

export class AccessibleNode {
  public readonly role: string;
  public readonly name: string;

  public constructor(role: string, name: string) {
    this.role = role;
    this.name = name;
  }

  public static async pageAsync(): Promise<readonly AccessibleNode[]> {
    const frames: unknown = await cdp().send("Page.getFrameTree");
    const frameId: string | null = typeof frames === "object" && !Object.isNull(frames) && "frameTree" in frames ? AccessibleNode.frameIdOf(frames.frameTree, location.href) : null;
    if (Object.isNull(frameId))
      throw new Error("The test's frame is not in the page's frame tree.");
    const tree: unknown = await cdp().send("Accessibility.getFullAXTree", { frameId });
    if (typeof tree !== "object" || Object.isNull(tree) || !("nodes" in tree) || !Array.isArray(tree.nodes))
      throw new Error("The test frame's accessible tree has no nodes.");
    const nodes: readonly unknown[] = tree.nodes;

    return nodes.filter(t => !AccessibleNode.isIgnored(t)).map(t => new AccessibleNode(AccessibleNode.roleOf(t), AccessibleNode.nameOf(t)));
  }

  private static frameIdOf(tree: unknown, url: string): string | null {
    if (typeof tree !== "object" || Object.isNull(tree) || !("frame" in tree) || typeof tree.frame !== "object" || Object.isNull(tree.frame))
      return null;
    const frame: object = tree.frame;
    if ("url" in frame && frame.url === url && "id" in frame && Object.isString(frame.id))
      return frame.id;
    const children: readonly unknown[] = "childFrames" in tree && Array.isArray(tree.childFrames) ? tree.childFrames : [];
    for (const child of children) {
      const found: string | null = AccessibleNode.frameIdOf(child, url);
      if (!Object.isNull(found))
        return found;
    }

    return null;
  }

  private static isIgnored(node: unknown): boolean {
    return typeof node === "object" && !Object.isNull(node) && "ignored" in node && node.ignored === true;
  }

  private static roleOf(node: unknown): string {
    return typeof node === "object" && !Object.isNull(node) && "role" in node ? AccessibleNode.valueOf(node.role) : "";
  }

  private static nameOf(node: unknown): string {
    return typeof node === "object" && !Object.isNull(node) && "name" in node ? AccessibleNode.valueOf(node.name) : "";
  }

  private static valueOf(field: unknown): string {
    return typeof field === "object" && !Object.isNull(field) && "value" in field && Object.isString(field.value) ? field.value : "";
  }
}
