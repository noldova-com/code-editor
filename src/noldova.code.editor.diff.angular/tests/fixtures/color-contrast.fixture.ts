/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ColorContrast {
  public readonly red: number;
  public readonly green: number;
  public readonly blue: number;
  public readonly alpha: number;

  private constructor(red: number, green: number, blue: number, alpha: number) {
    this.red = red;
    this.green = green;
    this.blue = blue;
    this.alpha = alpha;
  }

  public over(below: ColorContrast): ColorContrast {
    return new ColorContrast(this.red * this.alpha + below.red * (1 - this.alpha), this.green * this.alpha + below.green * (1 - this.alpha),
      this.blue * this.alpha + below.blue * (1 - this.alpha), 1);
  }

  public ratioTo(other: ColorContrast): number {
    const lighter: number = Math.max(this.luminance(), other.luminance());
    const darker: number = Math.min(this.luminance(), other.luminance());

    return Math.round((lighter + 0.05) / (darker + 0.05) * 100) / 100;
  }

  private luminance(): number {
    return 0.2126 * ColorContrast.linear(this.red) + 0.7152 * ColorContrast.linear(this.green) + 0.0722 * ColorContrast.linear(this.blue);
  }

  public static parse(computed: string): ColorContrast {
    const numbers: readonly number[] = (computed.match(/-?[\d.]+(?:e-?\d+)?/gu) ?? []).map(t => Number.parseFloat(t));
    const scale: number = computed.startsWith("color(") ? 1 : 255;
    const red: number | undefined = numbers[0];
    const green: number | undefined = numbers[1];
    const blue: number | undefined = numbers[2];
    if (Object.isUndefined(red) || Object.isUndefined(green) || Object.isUndefined(blue))
      throw new Error(`${computed} is no color.`);

    return new ColorContrast(red / scale, green / scale, blue / scale, numbers[3] ?? 1);
  }

  private static linear(channel: number): number {
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }
}
