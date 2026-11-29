/**
 * Paleta da capa: a cor que domina (vira o fundo) e as cores mais vivas e
 * diferentes entre si (viram os tons do DNA). Trabalha direto sobre os pixels.
 */

import { colorDistance, hexToHsl, hslToHex, rgbToHex } from "./color";

export interface Palette {
  dominant: string;
  colors: string[];
}

interface Bucket {
  r: number;
  g: number;
  b: number;
  count: number;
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
  if (!list.length) return { dominant: "#2a2540", colors: ["#e8c9a0", "#9fd8ff", "#b06cf2", "#ff8a1f"] };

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
  // Capas de uma cor só: cria vizinhos harmônicos a partir do tom principal.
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
  return { dominant, colors };
}
