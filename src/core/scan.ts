/**
 * Leitura do anel do código numa imagem em tons de cinza (um quadro da câmera).
 * A pessoa encaixa o anel num círculo-guia; aqui procuramos, em volta do guia,
 * o círculo exato (centro e raio) cujo anel forma um código válido.
 */

import { decodeRing, SLOTS, type CodePayload } from "./code";

export interface Gray {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

export interface Guide {
  cx: number;
  cy: number;
  r: number;
}

const SAMPLES = [0.38, 0.5, 0.62];
/** O anel pode estar girado: testamos três fases dentro de cada segmento. */
const PHASES = [0, 1 / 3, 2 / 3];

/**
 * Mede cada segmento do anel. Como o traço do código é fino e a pessoa nunca
 * encaixa o anel com precisão, cada ponto olha também um pouco para dentro e
 * para fora: `dark` guarda o valor mais escuro (tinta escura) e `light` o mais
 * claro (tinta clara).
 */
function sampleRing(img: Gray, cx: number, cy: number, r: number, phase: number, dark: number[], light: number[]): boolean {
  const { data, width, height } = img;
  const step = (Math.PI * 2) / SLOTS;
  const band = Math.max(1, r * 0.014);
  const radii = [r - band, r, r + band];
  for (let k = 0; k < SLOTS; k++) {
    let lo = 0;
    let hi = 0;
    for (const f of SAMPLES) {
      const a = (k + f + phase) * step;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      let min = Infinity;
      let max = -Infinity;
      for (const rr of radii) {
        const x = Math.round(cx + cos * rr);
        const y = Math.round(cy + sin * rr);
        if (x < 0 || y < 0 || x >= width || y >= height) return false;
        const v = data[y * width + x];
        if (v < min) min = v;
        if (v > max) max = v;
      }
      lo += min;
      hi += max;
    }
    dark[k] = lo / SAMPLES.length;
    light[k] = hi / SAMPLES.length;
  }
  return true;
}

/** Converte RGBA em cinza (luminância aproximada). */
export function toGray(rgba: ArrayLike<number>, width: number, height: number): Gray {
  const data = new Float32Array(width * height);
  for (let i = 0, p = 0; p < data.length; i += 4, p++) data[p] = rgba[i] * 0.299 + rgba[i + 1] * 0.587 + rgba[i + 2] * 0.114;
  return { data, width, height };
}

/**
 * Procura o código em volta do guia. A busca completa pode ser dividida em
 * `parts` fatias (uma por quadro da câmera) para não travar a tela.
 */
export function scanRing(img: Gray, guide: Guide, part = 0, parts = 1): CodePayload | null {
  const dark = new Array<number>(SLOTS);
  const light = new Array<number>(SLOTS);
  const offsets = [0, -0.025, 0.025, -0.05, 0.05, -0.075, 0.075];
  for (let rs = part; rs <= 24; rs += parts) {
    // Começa no raio do guia e vai alternando para fora e para dentro (até ±30%,
    // porque ninguém encaixa o anel com precisão segurando o celular).
    const scale = 1 + (rs % 2 ? 1 : -1) * Math.ceil(rs / 2) * 0.025;
    const r = guide.r * scale;
    if (r < 12) continue;
    for (const dx of offsets) {
      for (const dy of offsets) {
        for (const phase of PHASES) {
          if (!sampleRing(img, guide.cx + dx * guide.r, guide.cy + dy * guide.r, r, phase, dark, light)) continue;
          const found = decodeRing(dark) ?? decodeRing(light);
          if (found) return found;
        }
      }
    }
  }
  return null;
}
