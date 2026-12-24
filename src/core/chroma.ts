import { hexToOklch, maxChroma, oklchToHex, relativeLuminance, type Oklch } from "./color";

export type Polarity = "deep" | "radiant";

export interface ColorSource {
  hex: string;
  weight: number;
}

export interface Harmony {
  polarity: Polarity;
  surface: string;
  colors: string[];
}

export const DEEP_CEILING = 0.11;
export const RADIANT_FLOOR = 0.44;

const REACH = 46;
const MIN_ARC = { deep: 66, radiant: 58 };
const GOLD = { from: 60, to: 118, limit: 100 };
const BRIGHT_HUES = [95, 195];
const DEEP_START = 142;
const DEEP_SPAN = 256;
const DEEP_EMBER = 78;
const DEEP_LEVELS = [0.23, 0.41, 0.57];
const RADIANT_LEVELS = [0.73, 0.82, 0.895];
const NEUTRAL = 0.035;
const RADIANT_THRESHOLD = 0.66;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const wrap = (hue: number) => ((hue % 360) + 360) % 360;
const turn = (from: number, to: number) => ((to - from + 540) % 360) - 180;
const near = (hue: number, center: number, spread: number) => clamp(1 - Math.abs(turn(hue, center)) / spread, 0, 1);

export function polarityOf(sources: readonly ColorSource[]): Polarity {
  const total = sources.reduce((sum, { weight }) => sum + weight, 0);
  if (!total) return "deep";
  const light = sources.reduce((sum, { hex, weight }) => {
    const { l, c, h } = hexToOklch(hex);
    const golden = near(h, 88, 46) * Math.min(1, c / 0.12);
    return sum + weight * (l + 0.12 * golden);
  }, 0);
  return light / total >= RADIANT_THRESHOLD ? "radiant" : "deep";
}

function deepPosition(hue: number): number {
  const position = wrap(hue - DEEP_START);
  if (position <= DEEP_SPAN) return position;
  return position - DEEP_SPAN < DEEP_EMBER ? DEEP_SPAN : 0;
}

function gather(hues: number[], weights: number[], muted: boolean[], order: number[], polarity: Polarity): number[] {
  const deep = polarity === "deep";
  const places = deep ? hues.map(deepPosition) : hues.map(wrap);
  const distance = (from: number, to: number) => (deep ? to - from : turn(from, to));
  const pull = (value: number) => REACH * Math.tanh(value / REACH);
  const strain = (anchor: number) => places.reduce((sum, place, i) => sum + (muted[i] ? 0 : weights[i]) * Math.abs(distance(anchor, place) - pull(distance(anchor, place))), 0);
  const vivid = places.filter((_, i) => !muted[i]);
  const anchor = (vivid.length ? vivid : places).reduce((best, place) => (strain(place) < strain(best) - 1e-9 ? place : best));
  let offsets = places.map((place, i) => (vivid.length && muted[i] ? 0 : pull(distance(anchor, place))));
  const arc = Math.max(...offsets) - Math.min(...offsets);
  const least = MIN_ARC[polarity];
  if (arc < least) {
    const middle = (Math.max(...offsets) + Math.min(...offsets)) / 2;
    const hue = wrap((deep ? DEEP_START : 0) + anchor + middle);
    const nearest = BRIGHT_HUES.reduce((best, target) => (Math.abs(turn(hue, target)) < Math.abs(turn(hue, best)) ? target : best));
    const direction = turn(hue, nearest) < 0 ? -1 : 1;
    offsets = offsets.map((_, i) => middle + direction * least * (order.indexOf(i) / Math.max(1, order.length - 1) - 0.5));
  }
  if (!deep) {
    const top = anchor + Math.max(...offsets);
    const center = wrap(anchor + (Math.max(...offsets) + Math.min(...offsets)) / 2);
    const cool = center > GOLD.from && center < GOLD.to ? Math.max(0, wrap(top) - GOLD.limit) : 0;
    return offsets.map((offset) => wrap(anchor + offset - cool));
  }
  const low = anchor + Math.min(...offsets);
  const high = anchor + Math.max(...offsets);
  const shift = low < 0 ? -low : high > DEEP_SPAN ? DEEP_SPAN - high : 0;
  return offsets.map((offset) => wrap(DEEP_START + anchor + offset + shift));
}

function chromaCap(hue: number, polarity: Polarity): number {
  const violet = near(hue, 318, 52);
  const cyan = near(hue, 205, 40);
  const warm = near(hue, 40, 50);
  const base = polarity === "deep" ? 0.135 + 0.06 * warm : 0.125 + 0.045 * near(hue, 65, 55);
  const leaf = polarity === "deep" ? near(hue, 142, 44) : 0;
  return base - 0.05 * leaf - 0.035 * violet - 0.025 * cyan;
}

function radiantLevel(hue: number, level: number): number {
  return Math.max(level, 0.77 + 0.1 * near(hue, 98, 55));
}

function expose({ l, c, h }: Oklch, polarity: Polarity): string {
  const step = polarity === "deep" ? -0.004 : 0.004;
  const inside = (hex: string) => (polarity === "deep" ? relativeLuminance(hex) <= DEEP_CEILING : relativeLuminance(hex) >= RADIANT_FLOOR);
  let light = l;
  let hex = oklchToHex({ l: light, c: Math.min(c, maxChroma(light, h) * 0.94), h });
  while (!inside(hex) && light > 0.05 && light < 0.98) {
    light += step;
    hex = oklchToHex({ l: light, c: Math.min(c, maxChroma(light, h) * 0.94), h });
  }
  return hex;
}

export function trueLight(hex: string, polarity: Polarity): string {
  const { c, h } = hexToOklch(hex);
  const past = wrap(h - DEEP_START) - DEEP_SPAN;
  const hue = polarity === "deep" && past > 0 ? (past < DEEP_EMBER ? wrap(DEEP_START + DEEP_SPAN) : DEEP_START) : h;
  const cap = chromaCap(hue, polarity);
  return expose({ l: polarity === "deep" ? 0.55 : 0.82, c: c < NEUTRAL ? c : clamp(c * 1.15, cap * 0.8, cap), h: hue }, polarity);
}

export function harmonize(sources: readonly ColorSource[], polarity: Polarity = polarityOf(sources)): Harmony {
  const lights = sources.map(({ hex }) => hexToOklch(hex));
  const rank = lights
    .map(({ l, c }, i) => ({ i, value: l + 0.4 * c }))
    .sort((a, b) => a.value - b.value || a.i - b.i)
    .map(({ i }) => i);
  const hues = gather(
    lights.map(({ h }) => h),
    sources.map(({ weight }, i) => weight * (0.2 + Math.min(1, lights[i].c / 0.12))),
    lights.map(({ c }) => c < NEUTRAL),
    rank,
    polarity,
  );
  const levels = polarity === "deep" ? DEEP_LEVELS : RADIANT_LEVELS;
  const colors = lights.map(({ c }, i) => {
    const h = hues[i];
    const place = sources.length === 1 ? 1 : (rank.indexOf(i) * (levels.length - 1)) / (sources.length - 1);
    const level = levels[Math.floor(place)] + (levels[Math.ceil(place)] - levels[Math.floor(place)]) * (place % 1);
    const cap = chromaCap(h, polarity);
    const chroma = c < NEUTRAL ? cap * 0.5 : clamp(c * 1.15, cap * 0.8, cap);
    return expose({ l: polarity === "radiant" ? radiantLevel(h, level) : level, c: chroma, h }, polarity);
  });
  const base = hues[rank[0]];
  const surface = polarity === "deep" ? oklchToHex({ l: 0.14, c: 0.045, h: base }) : expose({ l: 0.76, c: 0.085, h: base }, polarity);
  return { polarity, surface, colors };
}
