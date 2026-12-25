/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

import { ColoringScope } from "../../../src/app/services/coloring-scope.ts";

describe("ColoringScope", () => {
  it("is coloring while any view in it is, and forgets a view that left", () => {
    TestBed.configureTestingModule({ providers: [ColoringScope] });
    const scope: ColoringScope = TestBed.inject(ColoringScope);
    const first: WritableSignal<boolean> = signal<boolean>(false);
    const second: WritableSignal<boolean> = signal<boolean>(true);
    const seen: boolean[] = [scope.isColoring()];

    const leaveFirst: () => void = scope.join(first);
    seen.push(scope.isColoring());
    const leaveSecond: () => void = scope.join(second);
    seen.push(scope.isColoring());
    second.set(false);
    seen.push(scope.isColoring());
    first.set(true);
    seen.push(scope.isColoring());
    leaveSecond();
    seen.push(scope.isColoring());
    leaveFirst();
    seen.push(scope.isColoring());

    expect(seen).toEqual([false, false, true, false, true, true, false]);
  });

  it("releases every view in it that holds its text back, but none that left", () => {
    TestBed.configureTestingModule({ providers: [ColoringScope] });
    const scope: ColoringScope = TestBed.inject(ColoringScope);
    const released: string[] = [];
    scope.join(signal<boolean>(true), () => released.push("first"));
    scope.join(signal<boolean>(true));
    const leave: () => void = scope.join(signal<boolean>(true), () => released.push("left"));
    scope.join(signal<boolean>(true), () => released.push("last"));

    leave();
    scope.release();

    expect(released).toEqual(["first", "last"]);
  });
});
