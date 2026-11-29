export interface RGB {
  r: number;
  g: number;
  b: number;
}

interface Lab {
  l: number;
  a: number;
  b: number;
}

export function hexToRgb(hex: string): RGB {
  let clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    clean = clean
      .split("")
      .map((c) => c + c)
      .join("");
  }
  const value = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(value)) return { r: 0, g: 0, b: 0 };
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (c: number) =>
    Math.round(Math.min(255, Math.max(0, c)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Mistura duas cores. `weight` 0 devolve `a`, 1 devolve `b`. */
export function mixHex(a: string, b: string, weight = 0.5): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex({
    r: ca.r + (cb.r - ca.r) * weight,
    g: ca.g + (cb.g - ca.g) * weight,
    b: ca.b + (cb.b - ca.b) * weight,
  });
}

function rgbToLab({ r, g, b }: RGB): Lab {
  // sRGB → linear → XYZ (D65) → CIELAB
  const lin = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const x = (lin[0] * 0.4124 + lin[1] * 0.3576 + lin[2] * 0.1805) / 0.95047;
  const y = lin[0] * 0.2126 + lin[1] * 0.7152 + lin[2] * 0.0722;
  const z = (lin[0] * 0.0193 + lin[1] * 0.1192 + lin[2] * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

/**
 * Distância perceptual entre duas cores (CIE76, ΔE).
 * Perto de 0 = praticamente iguais; acima de ~50 = muito diferentes.
 */
export function colorDistance(a: string, b: string): number {
  const la = rgbToLab(hexToRgb(a));
  const lb = rgbToLab(hexToRgb(b));
  return Math.sqrt((la.l - lb.l) ** 2 + (la.a - lb.a) ** 2 + (la.b - lb.b) ** 2);
}

/** Luminância relativa (WCAG), de 0 (preto) a 1 (branco). */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

/** Cor de texto legível (quase preto ou quase branco) sobre um fundo. */
export function readableTextColor(background: string): string {
  return relativeLuminance(background) > 0.35 ? "#141414" : "#f5f2ea";
}

/**
 * Clareia uma cor (misturando com branco) até o texto e as bordas pretas
 * ficarem legíveis sobre ela. Cores que já são claras voltam iguais.
 */
export function lightenForInk(hex: string, minLuminance = 0.45): string {
  let color = hex;
  for (let weight = 0.1; relativeLuminance(color) < minLuminance && weight <= 1; weight += 0.1) {
    color = mixHex(hex, "#ffffff", weight);
  }
  return color;
}

/** Contraste WCAG entre duas cores, de 1 (iguais) a 21 (preto e branco). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export interface HSL {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

export function hexToHsl(hex: string): HSL {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h * 60, s, l };
}

export function hslToHex({ h, s, l }: HSL): string {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  return rgbToHex({ r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 });
}

/**
 * Leva uma cor para mais claro ou mais escuro, mantendo o matiz,
 * até atingir o contraste pedido com o fundo. Devolve uma cor de verdade
 * (com o mesmo tom), não um preto ou branco genérico.
 */
export function pushToContrast(color: string, background: string, target = 4.5): string {
  if (contrastRatio(color, background) >= target) return color;
  const hsl = hexToHsl(color);
  const goLighter = relativeLuminance(background) < 0.18;
  let best = color;
  for (let step = 1; step <= 40; step++) {
    const l = goLighter ? hsl.l + ((1 - hsl.l) * step) / 40 : hsl.l - (hsl.l * step) / 40;
    // Perto dos extremos a saturação cai naturalmente; mantemos um pouco de cor.
    const candidate = hslToHex({ h: hsl.h, s: Math.min(1, hsl.s * 1.05), l });
    best = candidate;
    if (contrastRatio(candidate, background) >= target) return candidate;
  }
  return best;
}

/**
 * Cor de texto dinâmica: entre as cores candidatas (paleta da música),
 * escolhe a de maior contraste com o fundo e ajusta a luz dela até ficar
 * legível. O texto continua colorido, sem sombras nem contornos.
 */
export function inkFor(background: string, candidates: string[], target = 4.5): string {
  const pool = candidates.length ? candidates : [readableTextColor(background)];
  const scored = pool
    .map((c) => ({ c, score: contrastRatio(c, background) + hexToHsl(c).s * 1.5 }))
    .sort((a, b) => b.score - a.score);
  return pushToContrast(scored[0].c, background, target);
}
