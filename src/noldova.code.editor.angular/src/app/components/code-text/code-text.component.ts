/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, type InputSignal, type Signal } from "@angular/core";
import { type EditorRegistries, type ILanguageDefinition, TextDocument, UndoHistory } from "@noldova/code.editor";

import { Resources } from "../../../resources.ts";
import { CodeTextStrength } from "../../enums/code-text-strength.ts";
import { CodeEditorRegistries } from "../../services/code-editor-registries.ts";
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
  public readonly textStrength: InputSignal<CodeTextStrength> = input<CodeTextStrength>(CodeTextStrength.Thin);

  protected readonly document: Signal<TextDocument> = computed(() => {
    const text: string = this.text();
    const lineBreak: string = Resources.finalLineBreaks.find(t => text.endsWith(t)) ?? Resources.empty;

    return TextDocument.fromText(text.slice(0, text.length - lineBreak.length));
  });
  protected readonly history: Signal<UndoHistory> = computed(() => new UndoHistory(this.document()));
  private readonly registries: EditorRegistries = inject(CodeEditorRegistries).registries;
  protected readonly label: Signal<string> = computed(() => {
    const language: string | ILanguageDefinition | null = this.language();
    const definition: ILanguageDefinition | null = Object.isString(language) ? this.registries.languages.find(language) : language;
    if (Object.isNull(definition))
      return Object.isString(language) ? Resources.formatCodeLabel(language) : Resources.plainTextLabel;

    return Resources.formatCodeLabel(definition.aliases?.firstOrDefault() ?? definition.id);
  });
}
