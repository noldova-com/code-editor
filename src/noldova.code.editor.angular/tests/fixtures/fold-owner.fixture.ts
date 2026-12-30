/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComponentFixture } from "@angular/core/testing";
import { List } from "@noldova/context.collections";

import type { CodeEditorComponent } from "../../src/app/components/code-editor/code-editor.component.ts";
import { CodeFold } from "../../src/app/models/folding/code-fold.ts";

// Holds an editor's folds as an app does, and turns each one the editor asks for, at once or, while it waits, when the test says.
export class FoldOwner {
  public readonly asked: number[] = [];
  public waits: boolean = false;
  private readonly fixture: ComponentFixture<CodeEditorComponent>;
  private folds: readonly CodeFold[];

  private constructor(fixture: ComponentFixture<CodeEditorComponent>, folds: readonly CodeFold[]) {
    this.fixture = fixture;
    this.folds = folds;
    fixture.componentInstance.foldToggle.subscribe(t => {
      this.asked.push(t.startLine);
      if (!this.waits)
        this.turn(t.startLine);
    });
  }

  public get closed(): readonly number[] {
    return this.folds.filter(t => t.collapsed).map(t => t.startLine);
  }

  public press(code: "BracketLeft" | "BracketRight"): void {
    const mac: boolean = navigator.platform.startsWith("Mac");
    this.fixture.nativeElement.querySelector("textarea").dispatchEvent(new KeyboardEvent("keydown",
      { code, ctrlKey: !mac, shiftKey: !mac, metaKey: mac, altKey: mac, bubbles: true, cancelable: true }));
  }

  // Gives the folds anew at each move of the caret and each edit, as an owner that moves them with the text does.
  public renews(): void {
    this.fixture.componentInstance.selectionsChange.subscribe(() => this.give(this.folds.map(t => new CodeFold(t.startLine, t.lineCount, t.collapsed, t.label, t.headed, t.markColor, t.tailed))));
  }

  public turn(startLine: number): void {
    this.give(this.folds.map(t => t.startLine === startLine ? new CodeFold(t.startLine, t.lineCount, !t.collapsed, t.label, t.headed, t.markColor, t.tailed) : t));
  }

  private give(folds: readonly CodeFold[]): void {
    this.folds = folds;
    this.fixture.componentRef.setInput("folds", new List<CodeFold>(folds));
  }

  public static async ofAsync(fixture: ComponentFixture<CodeEditorComponent>, ...folds: readonly CodeFold[]): Promise<FoldOwner> {
    const owner: FoldOwner = new FoldOwner(fixture, folds);
    owner.give(folds);
    await fixture.whenStable();

    return owner;
  }
}
