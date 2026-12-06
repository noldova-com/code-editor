/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type CodeGutterAction, CodeGutterActions, type CodeGutterMarker } from "@noldova/code.editor.angular";
import { DiffSide, type LineChange } from "@noldova/code.editor.diff";
import { Dictionary, type IReadOnlyList, List } from "@noldova/context.collections";

import type { IDiffActions } from "../interfaces/i-diff-actions.ts";
import type { DiffAction } from "./diff-action.ts";
import { DiffActionEvent } from "./diff-action-event.ts";

export class DiffMarks {
  public static readonly none: DiffMarks = new DiffMarks(null, null, false);

  public readonly current: number | null;
  private readonly actions: IDiffActions | null;
  private readonly inline: boolean;
  private readonly owners: Dictionary<CodeGutterMarker, LineChange> = new Dictionary<CodeGutterMarker, LineChange>();
  private readonly given: Dictionary<LineChange, IReadOnlyList<DiffAction>> = new Dictionary<LineChange, IReadOnlyList<DiffAction>>();
  private readonly made: Dictionary<LineChange, CodeGutterActions | null> = new Dictionary<LineChange, CodeGutterActions | null>();

  public constructor(current: number | null, actions: IDiffActions | null, inline: boolean) {
    this.current = current;
    this.actions = actions;
    this.inline = inline;
  }

  public isCurrent(change: LineChange): boolean {
    return change.index === this.current;
  }

  public actionsAt(change: LineChange, side: DiffSide): CodeGutterActions | null {
    return this.places(change, side) ? this.groupOf(change) : null;
  }

  public groupOf(change: LineChange): CodeGutterActions | null {
    if (Object.isNull(this.actions))
      return null;
    const made: CodeGutterActions | null | undefined = this.made.tryGet(change);
    if (!Object.isUndefined(made))
      return made;
    const actions: IReadOnlyList<DiffAction> = this.actions.actionsOf(change);
    const group: CodeGutterActions | null = actions.any() ? new CodeGutterActions(new List<CodeGutterAction>(actions), this.isCurrent(change)) : null;
    this.given.set(change, actions);
    this.made.set(change, group);

    return group;
  }

  public own(marker: CodeGutterMarker, change: LineChange): CodeGutterMarker {
    this.owners.set(marker, change);

    return marker;
  }

  public eventOf(marker: CodeGutterMarker, action: CodeGutterAction): DiffActionEvent | null {
    const change: LineChange | undefined = this.owners.tryGet(marker);
    const found: DiffAction | null = Object.isUndefined(change) ? null : this.given.tryGet(change)?.firstOrDefault(t => t === action) ?? null;

    return Object.isUndefined(change) || Object.isNull(found) ? null : new DiffActionEvent(change, found);
  }

  private places(change: LineChange, side: DiffSide): boolean {
    if (!this.inline)
      return side === DiffSide.Modified;

    return side === DiffSide.Original ? change.originalLength > 0 : change.originalLength === 0;
  }
}
