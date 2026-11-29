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

function sampleRing(img: Gray, cx: number, cy: number, r: number, phase: number, out: number[]): boolean {
  const { data, width, height } = img;
  const step = (Math.PI * 2) / SLOTS;
  for (let k = 0; k < SLOTS; k++) {
    let sum = 0;
    for (const f of SAMPLES) {
      const a = (k + f + phase) * step;
      const x = Math.round(cx + Math.cos(a) * r);
      const y = Math.round(cy + Math.sin(a) * r);
      if (x < 0 || y < 0 || x >= width || y >= height) return false;
      sum += data[y * width + x];
    }
    out[k] = sum / SAMPLES.length;
  }
  return true;
}

/** Converte RGBA em cinza (luminância aproximada). */
export function toGray(rgba: ArrayLike<number>, width: number, height: number): Gray {
  const data = new Float32Array(width * height);
  for (let i = 0, p = 0; p < data.length; i += 4, p++) data[p] = rgba[i] * 0.299 + rgba[i + 1] * 0.587 + rgba[i + 2] * 0.114;
  return { data, width, height };
}

export function scanRing(img: Gray, guide: Guide): CodePayload | null {
  const values = new Array<number>(SLOTS);
  const offsets = [0, -0.02, 0.02, -0.04, 0.04, -0.06, 0.06];
  for (let rs = 0; rs <= 26; rs++) {
    // Começa no raio do guia e vai alternando para fora e para dentro.
    const scale = 1 + (rs % 2 ? 1 : -1) * Math.ceil(rs / 2) * 0.012;
    const r = guide.r * scale;
    if (r < 12) continue;
    for (const dx of offsets) {
      for (const dy of offsets) {
        for (const phase of PHASES) {
          if (!sampleRing(img, guide.cx + dx * guide.r, guide.cy + dy * guide.r, r, phase, values)) continue;
          const found = decodeRing(values);
          if (found) return found;
        }
      }
    }
  }
  return null;
}
