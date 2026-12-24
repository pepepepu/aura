import { colorDistance, hexToHsl, hslToHex, rgbToHex } from "./color";

export interface Swatch {
  hex: string;
  weight: number;
}

export interface Palette {
  dominant: string;
  colors: string[];
  swatches: Swatch[];
}

interface Bucket {
  r: number;
  g: number;
  b: number;
  count: number;
}

const FALLBACK_DOMINANT = "#2a2540";
const FALLBACK_COLORS = ["#e8c9a0", "#9fd8ff", "#b06cf2", "#ff8a1f"];

function measureSwatches(list: { hex: string; count: number }[], extracted: string[], generated: string[]): Swatch[] {
  const counts = new Array<number>(extracted.length).fill(0);
  let total = 0;
  for (const { hex, count } of list) {
    let nearest = 0;
    let shortest = Infinity;
    extracted.forEach((candidate, i) => {
      const distance = colorDistance(hex, candidate);
      if (distance < shortest) {
        shortest = distance;
        nearest = i;
      }
    });
    counts[nearest] += count;
    total += count;
  }
  return [...extracted.map((hex, i) => ({ hex, weight: counts[i] / total })), ...generated.map((hex) => ({ hex, weight: 0 }))];
}

export function paletteFromPixels(data: ArrayLike<number>, maxColors = 5): Palette {
  const buckets = new Map<number, Bucket>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { r: 0, g: 0, b: 0, count: 0 };
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    bucket.count++;
    buckets.set(key, bucket);
  }
  const list = [...buckets.values()]
    .map((b) => ({ hex: rgbToHex({ r: b.r / b.count, g: b.g / b.count, b: b.b / b.count }), count: b.count }))
    .sort((a, b) => b.count - a.count);
  if (!list.length) {
    return {
      dominant: FALLBACK_DOMINANT,
      colors: [...FALLBACK_COLORS],
      swatches: [{ hex: FALLBACK_DOMINANT, weight: 1 }, ...FALLBACK_COLORS.map((hex) => ({ hex, weight: 0 }))],
    };
  }

  const dominant = list[0].hex;
  const scored = list
    .map((c) => ({ ...c, score: Math.sqrt(c.count) * (0.25 + hexToHsl(c.hex).s) }))
    .sort((a, b) => b.score - a.score);

  const colors: string[] = [];
  for (const c of scored) {
    if (colors.length >= maxColors) break;
    if (colorDistance(c.hex, dominant) < 14) continue;
    if (colors.some((chosen) => colorDistance(chosen, c.hex) < 20)) continue;
    colors.push(c.hex);
  }
  const extracted = [dominant, ...colors];
  const base = hexToHsl(colors[0] ?? dominant);
  for (let i = 1; colors.length < 4; i++) {
    colors.push(
      hslToHex({
        h: base.h + i * 47,
        s: Math.max(0.45, base.s),
        l: base.l < 0.5 ? 0.62 : 0.38,
      }),
    );
  }
  return { dominant, colors, swatches: measureSwatches(list, extracted, colors.slice(extracted.length - 1)) };
}
