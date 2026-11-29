/**
 * Análise do som no próprio navegador, sem servidor e sem bibliotecas.
 *
 * Recebe as amostras (mono) da prévia e devolve, quadro a quadro, o que
 * o ouvido percebe: volume, brilho, textura e quais notas soam.
 */

import { detectKey, type Key } from "./harmony";

export const FRAME = 2048;
export const HOP = 1024;

export interface Frame {
  rms: number; // volume, 0..1
  brightness: number; // centróide espectral normalizado, 0..1
  texture: number; // planicidade espectral: 0 tonal, 1 ruído
  flux: number; // mudança em relação ao quadro anterior
  chroma: number[]; // 12 notas, soma 1
}

export interface SoundProfile {
  frames: Frame[];
  key: Key;
  chroma: number[];
  loudness: number; // 0..1
  dynamics: number; // 0..1, distância entre partes calmas e fortes
  brightness: number; // 0..1
  texture: number; // 0..1
  pulse: number; // batidas por minuto estimadas
  density: number; // 0..1, quantidade de ataques por segundo
}

/** FFT iterativa radix-2, no lugar. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const next = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = next;
      }
    }
  }
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Junta canais em mono. */
export function toMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const out = new Float32Array(channels[0].length);
  for (const ch of channels) for (let i = 0; i < out.length; i++) out[i] += ch[i] / channels.length;
  return out;
}

/**
 * Analisa as amostras. Trabalha em lotes e devolve o controle ao navegador
 * entre eles, para as animações seguirem fluidas enquanto a análise roda.
 */
export async function analyzeSamples(
  samples: Float32Array,
  sampleRate: number,
  onProgress?: (progress: number) => void,
): Promise<SoundProfile> {
  const window = new Float64Array(FRAME).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1)));
  const bins = FRAME / 2;
  const binHz = sampleRate / FRAME;
  const pitchOfBin = new Int8Array(bins).fill(-1);
  for (let b = 1; b < bins; b++) {
    const f = b * binHz;
    if (f >= 55 && f <= 4200) pitchOfBin[b] = ((Math.round(12 * Math.log2(f / 440)) + 69) % 12 + 12) % 12;
  }

  const total = Math.max(1, Math.floor((samples.length - FRAME) / HOP));
  const raw: Frame[] = [];
  const re = new Float64Array(FRAME);
  const im = new Float64Array(FRAME);
  let prevMag = new Float64Array(bins);

  for (let f = 0; f < total; f++) {
    const offset = f * HOP;
    let energy = 0;
    for (let i = 0; i < FRAME; i++) {
      const s = samples[offset + i] ?? 0;
      energy += s * s;
      re[i] = s * window[i];
      im[i] = 0;
    }
    fft(re, im);

    const mag = new Float64Array(bins);
    let sum = 0;
    let weighted = 0;
    let logSum = 0;
    let flux = 0;
    const chroma = new Array(12).fill(0);
    for (let b = 1; b < bins; b++) {
      const m = Math.hypot(re[b], im[b]);
      mag[b] = m;
      sum += m;
      weighted += m * b * binHz;
      logSum += Math.log(m + 1e-12);
      const diff = m - prevMag[b];
      if (diff > 0) flux += diff;
      if (pitchOfBin[b] >= 0) chroma[pitchOfBin[b]] += m * m;
    }
    prevMag = mag;
    const mean = sum / (bins - 1);
    const chromaSum = chroma.reduce((s, v) => s + v, 0) || 1;
    raw.push({
      rms: Math.sqrt(energy / FRAME),
      brightness: sum ? weighted / sum : 0,
      texture: mean > 1e-9 ? Math.exp(logSum / (bins - 1)) / mean : 0,
      flux,
      chroma: chroma.map((v) => v / chromaSum),
    });

    if (f % 48 === 47) {
      onProgress?.(f / total);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  onProgress?.(1);

  // Normalizações que não dependem do volume da gravação.
  const rmsValues = raw.map((fr) => fr.rms);
  const loudPeak = percentile(rmsValues, 0.98) || 1;
  const fluxPeak = percentile(raw.map((fr) => fr.flux), 0.98) || 1;
  const nyquist = sampleRate / 2;
  const frames: Frame[] = raw.map((fr) => ({
    rms: clamp01(fr.rms / loudPeak),
    brightness: clamp01(Math.log2(1 + fr.brightness) / Math.log2(1 + nyquist * 0.35)),
    texture: clamp01(fr.texture * 3),
    flux: clamp01(fr.flux / fluxPeak),
    chroma: fr.chroma,
  }));

  const chroma = new Array(12).fill(0);
  for (const fr of frames) for (let i = 0; i < 12; i++) chroma[i] += fr.chroma[i] * (0.2 + fr.rms);
  const chromaTotal = chroma.reduce((s, v) => s + v, 0) || 1;
  const meanChroma = chroma.map((v) => v / chromaTotal);

  const db = rmsValues.map((v) => 20 * Math.log10(v + 1e-6));
  const dynamics = clamp01((percentile(db, 0.95) - percentile(db, 0.15)) / 24);
  const loudness = clamp01((percentile(db, 0.6) + 40) / 34);

  const { pulse, density } = estimatePulse(frames.map((fr) => fr.flux), sampleRate / HOP);

  const avg = (pick: (fr: Frame) => number) => frames.reduce((s, fr) => s + pick(fr), 0) / (frames.length || 1);

  return {
    frames,
    key: detectKey(meanChroma),
    chroma: meanChroma,
    loudness,
    dynamics,
    brightness: avg((fr) => fr.brightness),
    texture: avg((fr) => fr.texture),
    pulse,
    density,
  };
}

/** Pulso por autocorrelação da curva de ataques, entre 60 e 180 bpm. */
export function estimatePulse(onsets: number[], framesPerSecond: number): { pulse: number; density: number } {
  const n = onsets.length;
  if (n < 32) return { pulse: 0, density: 0 };
  const mean = onsets.reduce((s, v) => s + v, 0) / n;
  const centered = onsets.map((v) => v - mean);
  const minLag = Math.max(1, Math.floor((60 / 180) * framesPerSecond));
  const maxLag = Math.min(n - 1, Math.ceil((60 / 60) * framesPerSecond));
  let bestLag = minLag;
  let best = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let acc = 0;
    for (let i = 0; i + lag < n; i++) acc += centered[i] * centered[i + lag];
    acc /= n - lag;
    // Leve preferência por andamentos próximos de 110 bpm, como o ouvido faz.
    const bpm = (60 * framesPerSecond) / lag;
    const weight = Math.exp(-0.5 * (Math.log2(bpm / 110) / 0.9) ** 2);
    if (acc * weight > best) {
      best = acc * weight;
      bestLag = lag;
    }
  }
  let peaks = 0;
  for (let i = 1; i < n - 1; i++) {
    if (onsets[i] > 0.35 && onsets[i] > onsets[i - 1] && onsets[i] >= onsets[i + 1]) peaks++;
  }
  const seconds = n / framesPerSecond;
  return { pulse: Math.round((60 * framesPerSecond) / bestLag), density: clamp01(peaks / seconds / 6) };
}
