/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, input, type InputSignal, type Signal } from "@angular/core";
import { type ILanguageDefinition, TextDocument, UndoHistory } from "@noldova/code.editor";

import { Resources } from "../../../resources.ts";
import { CodeEditorComponent } from "../code-editor/code-editor.component.ts";

@Component({
  selector: "noldova-code-text",
  imports: [CodeEditorComponent],
  templateUrl: "./code-text.component.html",
  styleUrl: "./code-text.component.css",
  host: {
    "class": Resources.codeTextClass
  }
})
export class CodeTextComponent {
  public readonly text: InputSignal<string> = input.required<string>();
  public readonly language: InputSignal<string | ILanguageDefinition | null> = input<string | ILanguageDefinition | null>(null);

  protected readonly document: Signal<TextDocument> = computed(() => TextDocument.fromText(this.text().replace(Resources.finalLineBreakPattern, Resources.empty)));
  protected readonly history: Signal<UndoHistory> = computed(() => new UndoHistory(this.document()));
  protected readonly label: string = Resources.codeTextLabel;
}
