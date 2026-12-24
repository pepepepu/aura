import { hexToOklab, hexToOklch, maxChroma, oklabToLinear, oklchToHex, relativeLuminance, type Oklab } from "./color";

export interface Tint {
  ink: string;
  inkSoft: string;
  hairline: string;
  focusRing: string;
  shade: string;
  glow: string;
}

export const TEXT_CONTRAST = 4.5;
export const LINE_CONTRAST = 3;
export const GRAIN_AGAINST = 0.1;

const STEPS = 6;
const INK_GOAL = 7;
const SOFT_GOAL = 4.6;
const LINE_GOAL = 3.2;
const LIGHT_END = 0.975;
const DARK_END = 0.13;

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const encode = (value: number) => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);
const decode = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

function exposures(color: Oklab): [number, number] {
  const channels = oklabToLinear(color).map((value) => encode(clamp(value)));
  const seen = (target: number) => {
    const [r, g, b] = channels.map((value) => decode(value + (target - value) * GRAIN_AGAINST));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  return [seen(0), seen(1)];
}

export function luminanceRange(colors: readonly string[]): { low: number; high: number } {
  const points = colors.map(hexToOklab);
  let low = 1;
  let high = 0;
  const visit = (index: number, left: number, sum: Oklab) => {
    if (index === points.length - 1) {
      const share = left / STEPS;
      const [dark, light] = exposures([sum[0] + points[index][0] * share, sum[1] + points[index][1] * share, sum[2] + points[index][2] * share]);
      low = Math.min(low, dark);
      high = Math.max(high, light);
      return;
    }
    for (let used = 0; used <= left; used++) {
      const share = used / STEPS;
      visit(index + 1, left - used, [sum[0] + points[index][0] * share, sum[1] + points[index][1] * share, sum[2] + points[index][2] * share]);
    }
  };
  visit(0, STEPS, [0, 0, 0]);
  return { low, high };
}

const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

export function worstContrast(color: string, colors: readonly string[]): number {
  const { low, high } = luminanceRange(colors);
  const own = relativeLuminance(color);
  return own > low && own < high ? 1 : Math.min(ratio(own, low), ratio(own, high));
}

const sepia = (hue: number) => (hue > 58 && hue < 128 ? 58 + (hue - 58) * 0.12 : hue);

const reach = (l: number, c: number, h: number) => oklchToHex({ l, c: Math.min(c, maxChroma(l, h) * 0.95), h });

export function duotoneFor(colors: readonly string[], bright: boolean): Pick<Tint, "shade" | "glow"> {
  const lights = colors.map(hexToOklch);
  const [lightest, second] = [...lights].sort((a, b) => b.l - a.l);
  const vivid = bright ? lights.reduce((best, light) => (light.c > best.c ? light : best)) : (second ?? lightest);
  const tone = Math.min(1, vivid.c / 0.09);
  if (bright) return { shade: reach(0.24, 0.1 * tone, sepia(vivid.h)), glow: reach(0.86, 0.085 * tone, lightest.h) };
  return { shade: reach(0.34, 0.13 * tone, vivid.h), glow: reach(0.92, 0.075 * tone, lightest.h) };
}

export function tintFor(colors: readonly string[], lead: string = colors[0]): Tint {
  const { low, high } = luminanceRange(colors);
  const { h: hue, c } = hexToOklch(lead);
  const bright = 0.93 / (high + 0.05) >= (low + 0.05) / 0.053;
  const h = bright ? hue : sepia(hue);
  const worst = (hex: string) => {
    const own = relativeLuminance(hex);
    return own > low && own < high ? 1 : Math.min(ratio(own, low), ratio(own, high));
  };
  const push = (start: number, chroma: number, goal: number) => {
    const end = bright ? LIGHT_END : DARK_END;
    const paint = (step: number) => {
      const l = start + ((end - start) * step) / 40;
      return oklchToHex({ l, c: Math.min(chroma, maxChroma(l, h) * 0.9), h });
    };
    for (let step = 0; step < 40; step++) {
      const hex = paint(step);
      if (worst(hex) >= goal) return hex;
    }
    return paint(40);
  };
  const depth = Math.min(1, 0.4 + c / 0.12);
  const text = bright
    ? { ink: push(0.93, 0.03 * depth, INK_GOAL), inkSoft: push(0.8, 0.05 * depth, SOFT_GOAL), hairline: push(0.6, 0.07 * depth, LINE_GOAL), focusRing: push(0.84, 0.075 * depth, SOFT_GOAL) }
    : { ink: push(0.31, 0.075 * depth, INK_GOAL), inkSoft: push(0.5, 0.09 * depth, SOFT_GOAL), hairline: push(0.62, 0.09 * depth, LINE_GOAL), focusRing: push(0.44, 0.11 * depth, SOFT_GOAL) };
  return { ...text, ...duotoneFor(colors, !bright) };
}
