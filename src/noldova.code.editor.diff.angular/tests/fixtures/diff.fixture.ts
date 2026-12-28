/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { DebugElement } from "@angular/core";
import type { ComponentFixture } from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { type IBackgroundRunner, type ILineTokenizer, TextDocument, type TextPosition, UndoHistory } from "@noldova/code.editor";
import { CodeEditorClasses, CodeEditorComponent, CodeEditorRegistries } from "@noldova/code.editor.angular";
import { type DiffSide, DocumentDiff } from "@noldova/code.editor.diff";
import { Dictionary, KeyValuePair } from "@noldova/context.collections";
import { userEvent } from "vitest/browser";

import { DiffEditorComponent } from "../../src/app/components/diff-editor/diff-editor.component.ts";
import type { DiffLayout } from "../../src/app/enums/diff-layout.ts";
import { Resources } from "../../src/resources.ts";
import { ActionBox } from "./action-box.fixture.ts";
import { BandReach } from "./band-reach.fixture.ts";
import { ColorContrast } from "./color-contrast.fixture.ts";
import { DiffInputs } from "./diff-inputs.fixture.ts";
import { DiffSelectors } from "./diff-selectors.fixture.ts";
import { DiffValues } from "./diff-values.fixture.ts";
import { DomWait } from "./dom-wait.fixture.ts";
import { FixedHighlighter } from "./fixed-highlighter.fixture.ts";
import { GutterEdge } from "./gutter-edge.fixture.ts";
import { PageStyle } from "./page-style.fixture.ts";
import { RowKind } from "./row-kind.fixture.ts";
import { StripMark } from "./strip-mark.fixture.ts";

export class DiffFixture {
  public readonly fixture: ComponentFixture<DiffEditorComponent>;
  public readonly diff: DocumentDiff;

  public constructor(fixture: ComponentFixture<DiffEditorComponent>, diff: DocumentDiff) {
    this.fixture = fixture;
    this.diff = diff;
  }

  public get panes(): number {
    return this.all(this.host, DiffSelectors.pane).length;
  }

  public get host(): HTMLElement {
    return this.fixture.nativeElement;
  }

  public get status(): string {
    return this.one(this.host, DiffSelectors.status).textContent;
  }

  public pane(index: number): HTMLElement {
    return this.all(this.host, DiffSelectors.pane)[index] ?? DiffFixture.missing(`pane ${index}`);
  }

  public view(index: number): CodeEditorComponent {
    const element: HTMLElement = this.pane(index);
    const debug: DebugElement | undefined = this.fixture.debugElement.queryAll(By.directive(CodeEditorComponent)).find(t => t.nativeElement === element);

    return debug?.injector.get(CodeEditorComponent) ?? DiffFixture.missing(`view ${index}`);
  }

  public one(inside: HTMLElement, selector: string): HTMLElement {
    return inside.querySelector<HTMLElement>(selector) ?? DiffFixture.missing(selector);
  }

  public all(inside: HTMLElement, selector: string): readonly HTMLElement[] {
    return [...inside.querySelectorAll<HTMLElement>(selector)];
  }

  public texts(pane: number, selector: string): readonly string[] {
    return this.all(this.pane(pane), selector).map(t => t.textContent);
  }

  public numbers(pane: number): readonly string[] {
    return this.all(this.pane(pane), DiffSelectors.lineNumber)
      .map(t => [...this.all(t, DiffSelectors.number).map(n => n.textContent), this.one(t, DiffSelectors.sign).textContent].join("|"));
  }

  public kinds(pane: number): readonly string[] {
    const element: HTMLElement = this.pane(pane);
    const named: Dictionary<string, string> = new Dictionary<string, string>([
      new KeyValuePair(PageStyle.paintOf(Resources.addedBackground, element), RowKind.Added),
      new KeyValuePair(PageStyle.paintOf(Resources.removedBackground, element), RowKind.Removed),
      new KeyValuePair(PageStyle.paintOf(Resources.addedCurrent, element), RowKind.Added),
      new KeyValuePair(PageStyle.paintOf(Resources.removedCurrent, element), RowKind.Removed)
    ]);

    return this.all(element, DiffSelectors.row).map(t => {
      if (t.classList.contains(CodeEditorClasses.rowSpacer))
        return RowKind.Spacer;
      if (t.classList.contains(CodeEditorClasses.rowFold))
        return RowKind.Fold;
      if (t.classList.contains(DiffSelectors.barRowClass))
        return RowKind.Bar;
      const paint: HTMLElement | null = t.querySelector<HTMLElement>(DiffSelectors.paint);
      if (Object.isNull(paint))
        return RowKind.Plain;
      const color: string = getComputedStyle(paint).backgroundColor;

      return named.tryGet(color) ?? color;
    });
  }

  public lineNumber(pane: number, row: number): HTMLElement {
    return this.all(this.pane(pane), DiffSelectors.lineNumber)[row] ?? DiffFixture.missing(`line number ${row} in pane ${pane}`);
  }

  public edge(pane: number, row: number): GutterEdge | null {
    const cell: HTMLElement = this.lineNumber(pane, row);
    const stripe: HTMLElement | null = cell.querySelector<HTMLElement>(DiffSelectors.edge);
    if (Object.isNull(stripe))
      return null;
    const box: DOMRect = stripe.getBoundingClientRect();
    const gutter: DOMRect = this.one(this.pane(pane), DiffSelectors.gutter).getBoundingClientRect();

    return new GutterEdge(PageStyle.rem(box.left - gutter.left), PageStyle.rem(box.width), PageStyle.rem(box.height - cell.getBoundingClientRect().height),
      getComputedStyle(stripe).backgroundColor);
  }

  public bandReach(pane: number, row: number): BandReach {
    const scroller: DOMRect = this.one(this.pane(pane), DiffSelectors.scroller).getBoundingClientRect();
    const gutter: HTMLElement = this.one(this.pane(pane), DiffSelectors.gutter);
    const cell: HTMLElement = this.lineNumber(pane, row);
    const line: HTMLElement = this.all(this.pane(pane), DiffSelectors.row)[row] ?? DiffFixture.missing(`row ${row} in pane ${pane}`);
    const lineBox: DOMRect = line.getBoundingClientRect();
    const hatch: CSSStyleDeclaration = getComputedStyle(line, DiffValues.before);
    const hatched: boolean = hatch.backgroundImage.includes(DiffValues.stripes);
    const start: number = hatched ? Math.max(lineBox.left + Number.parseFloat(hatch.left), scroller.left) : cell.getBoundingClientRect().left;
    const under: string = hatched ? getComputedStyle(gutter).backgroundColor : getComputedStyle(line).backgroundColor;

    return new BandReach(PageStyle.rem(start - scroller.left), PageStyle.rem(lineBox.left - cell.getBoundingClientRect().right),
      PageStyle.rem(Math.max(0, scroller.right - lineBox.right)), [getComputedStyle(cell).backgroundColor, under], hatched);
  }

  public numberColor(pane: number, row: number): string {
    return getComputedStyle(this.one(this.lineNumber(pane, row), DiffSelectors.number)).color;
  }

  public sign(pane: number, row: number): string {
    const sign: HTMLElement = this.one(this.lineNumber(pane, row), DiffSelectors.sign);

    return `${getComputedStyle(sign).display} ${sign.textContent}`;
  }

  public actions(pane: number, row: number): readonly HTMLButtonElement[] {
    return [...this.lineNumber(pane, row).querySelectorAll<HTMLButtonElement>("button")];
  }

  public action(pane: number, row: number, index: number): HTMLButtonElement {
    return this.actions(pane, row)[index] ?? DiffFixture.missing(`action ${index} on row ${row} in pane ${pane}`);
  }

  public actionBoxes(pane: number, row: number): readonly ActionBox[] {
    const cell: DOMRect = this.lineNumber(pane, row).getBoundingClientRect();
    const strip: DOMRect = this.one(this.lineNumber(pane, row), DiffSelectors.strip).getBoundingClientRect();

    return this.actions(pane, row).map(t => ActionBox.of(t, cell, strip, n => PageStyle.rem(n)));
  }

  public actionEdgesHit(pane: number, row: number): readonly string[] {
    return this.actions(pane, row).flatMap(t => {
      const box: DOMRect = t.getBoundingClientRect();
      const middle: DOMPoint = new DOMPoint(box.left + box.width / 2, box.top + box.height / 2);
      const probes: readonly DOMPoint[] = [new DOMPoint(Math.ceil(box.left), middle.y), new DOMPoint(Math.floor(box.right) - 1, middle.y),
        new DOMPoint(middle.x, Math.ceil(box.top)), new DOMPoint(middle.x, Math.floor(box.bottom) - 1)];
      return probes.map(p => {
        const hit: Element | null = document.elementFromPoint(p.x, p.y);
        return t.contains(hit) ? DiffValues.hitAction : `${hit?.tagName ?? "nothing"}.${hit?.className.toString() ?? ""} at ${PageStyle.rem(p.x - box.left)}, ${PageStyle.rem(p.y - box.top)}`;
      });
    });
  }

  public actionLabels(pane: number): readonly (readonly string[])[] {
    return this.all(this.pane(pane), DiffSelectors.lineNumber)
      .map((_, row) => this.actions(pane, row).map(t => t.getAttribute("aria-label") ?? DiffFixture.missing(`label of an action on row ${row}`)));
  }

  public actionOpacity(pane: number, row: number): string {
    return getComputedStyle(this.action(pane, row, 0)).opacity;
  }

  public strips(pane: number): readonly (readonly number[])[] {
    const gutter: DOMRect = this.one(this.pane(pane), DiffSelectors.gutter).getBoundingClientRect();

    return this.all(this.pane(pane), DiffSelectors.strip).map(t => [PageStyle.rem(t.getBoundingClientRect().left - gutter.left), PageStyle.rem(t.getBoundingClientRect().width)]);
  }

  public stripMarks(pane: number): readonly StripMark[] {
    return this.all(this.pane(pane), DiffSelectors.strip).map(t => StripMark.of(t, PageStyle.rem));
  }

  public async hoverAsync(pane: number, row: number, selector: string = DiffSelectors.lineNumber): Promise<string> {
    await userEvent.hover(this.all(this.pane(pane), selector)[row] ?? DiffFixture.missing(`${selector} ${row} in pane ${pane}`));
    await this.stableAsync();

    return this.actionOpacity(1, 1);
  }

  public rowPaint(pane: number, row: number): string {
    const line: HTMLElement = this.all(this.pane(pane), DiffSelectors.row)[row] ?? DiffFixture.missing(`row ${row} in pane ${pane}`);

    return getComputedStyle(this.one(line, DiffSelectors.paint)).backgroundColor;
  }

  public headers(): readonly (readonly string[])[] {
    return this.all(this.host, DiffSelectors.header).map(t => [...t.children].map(c => c.textContent));
  }

  public headerStarts(): readonly (readonly number[])[] {
    return this.all(this.host, DiffSelectors.header).map((t, index) => {
      const parts: readonly HTMLElement[] = [...t.querySelectorAll<HTMLElement>("span")];
      const code: number = this.all(this.pane(index), DiffSelectors.line)[0]?.getBoundingClientRect().left ?? Number.NaN;

      return parts.map((part, at) => PageStyle.rem(part.getBoundingClientRect().left - (at === 0 ? code : parts[at - 1]?.getBoundingClientRect().right ?? Number.NaN)));
    });
  }

  public headerPaints(): readonly (readonly string[])[] {
    return this.all(this.host, DiffSelectors.header).map(t => [getComputedStyle(t).backgroundColor,
      ...[...t.querySelectorAll<HTMLElement>("span")].map(part => `${getComputedStyle(part).color} ${getComputedStyle(part).fontWeight}`)]);
  }

  public headerBoxes(): readonly (readonly number[])[] {
    const host: DOMRect = this.host.getBoundingClientRect();

    return this.all(this.host, DiffSelectors.header).map((t, index) => {
      const box: DOMRect = t.getBoundingClientRect();
      const pane: DOMRect = this.pane(index).getBoundingClientRect();

      return [box.top - host.top, box.height, box.left - pane.left, box.width - pane.width, pane.top - box.bottom].map(n => PageStyle.rem(n));
    });
  }

  public changeContrast(pane: number, index: number, line: string): number {
    const element: HTMLElement = this.pane(pane);
    const code: ColorContrast = ColorContrast.parse(PageStyle.paintOf("var(--nol-code)", element));
    const change: HTMLElement = this.all(element, DiffSelectors.change)[index] ?? DiffFixture.missing(`change highlight ${index} in pane ${pane}`);
    const highlight: ColorContrast = ColorContrast.parse(getComputedStyle(change).backgroundColor).over(code);

    return highlight.ratioTo(ColorContrast.parse(PageStyle.paintOf(line, element)).over(code));
  }

  public tokenContrast(pane: number, token: string, line: string): number {
    const element: HTMLElement = this.pane(pane);
    const code: ColorContrast = ColorContrast.parse(PageStyle.paintOf("var(--nol-code)", element));

    return ColorContrast.parse(PageStyle.paintOf(token, element)).over(code).ratioTo(ColorContrast.parse(PageStyle.paintOf(line, element)).over(code));
  }

  public toggles(pane: number): readonly string[] {
    return this.all(this.pane(pane), DiffSelectors.foldToggle).map(t => t.textContent);
  }

  public box(pane: number, selector: string, index: number): DOMRect {
    return (this.all(this.pane(pane), selector)[index] ?? DiffFixture.missing(`${selector} ${index}`)).getBoundingClientRect();
  }

  public click(pane: number, row: number): void {
    const box: DOMRect = this.box(pane, DiffSelectors.line, row);
    const scroller: HTMLElement = this.one(this.pane(pane), DiffSelectors.scroller);
    scroller.dispatchEvent(new MouseEvent(DiffValues.mouseDown, { clientX: box.left + 1, clientY: box.top + box.height / 2, bubbles: true, cancelable: true, button: 0 }));
    document.dispatchEvent(new MouseEvent(DiffValues.mouseUp, { bubbles: true }));
  }

  public async stableAsync(): Promise<void> {
    await this.fixture.whenStable();
  }

  public static async renderAsync(original: string, modified: string, layout: DiffLayout, tokenizer: ILineTokenizer | null = null,
    runner?: IBackgroundRunner, inputs: Readonly<Record<string, unknown>> = {}, missing: DiffSide | null = null): Promise<DiffFixture> {
    const diff: DocumentDiff = new DocumentDiff(TextDocument.fromText(original), TextDocument.fromText(modified), undefined, runner, missing);
    await diff.settledAsync();

    return await DiffFixture.openAsync(diff, layout, tokenizer, inputs);
  }

  public static open(diff: DocumentDiff, layout: DiffLayout, tokenizer: ILineTokenizer | null = null, inputs: Readonly<Record<string, unknown>> = {},
    styles: Readonly<Record<string, string>> = {}): DiffFixture {
    const fixture: ComponentFixture<DiffEditorComponent> = TestBed.createComponent(DiffEditorComponent);
    fixture.nativeElement.style.height = "20rem";
    fixture.nativeElement.style.width = "40rem";
    for (const [name, value] of Object.entries(styles))
      fixture.nativeElement.style.setProperty(name, value);
    fixture.componentRef.setInput(DiffInputs.diff, diff);
    fixture.componentRef.setInput(DiffInputs.history, new UndoHistory(diff.modified));
    fixture.componentRef.setInput(DiffInputs.originalLabel, "Original");
    fixture.componentRef.setInput(DiffInputs.modifiedLabel, "Modified");
    fixture.componentRef.setInput(DiffInputs.layout, layout);
    fixture.componentRef.setInput(DiffInputs.language, Object.isNull(tokenizer) ? null
      : FixedHighlighter.register(TestBed.inject(CodeEditorRegistries).registries, () => Promise.resolve(tokenizer)).id);
    for (const [name, value] of Object.entries(inputs))
      fixture.componentRef.setInput(name, value);
    const rendered: DiffFixture = new DiffFixture(fixture, diff);
    fixture.autoDetectChanges();

    return rendered;
  }

  public static async openAsync(diff: DocumentDiff, layout: DiffLayout, tokenizer: ILineTokenizer | null = null,
    inputs: Readonly<Record<string, unknown>> = {}): Promise<DiffFixture> {
    const rendered: DiffFixture = DiffFixture.open(diff, layout, tokenizer, inputs);
    await rendered.stableAsync();
    await DomWait.untilAsync("the lines render", () => rendered.all(rendered.host, DiffSelectors.line).length > 0);

    return rendered;
  }

  public static useSettings(values: Readonly<Record<string, unknown>>): void {
    TestBed.inject(CodeEditorRegistries).registries.settings.setUserValues(values);
  }

  private static missing(what: string): never {
    throw new Error(`No ${what} in the diff view.`);
  }

  public static lines(count: number): readonly string[] {
    return Array.from({ length: count }, (_, i) => `line ${i}`);
  }

  public static where(position: TextPosition): string {
    return `${position.line}:${position.column}`;
  }
}
