import { detectKey, type Key } from "./harmony";

export const FRAME = 2048;
export const HOP = 1024;

export interface Frame {
  rms: number;
  brightness: number;
  texture: number;
  flux: number;
  chroma: number[];
  bass: number;
  mid: number;
  treble: number;
}

export interface Bands {
  bass: number;
  mid: number;
  treble: number;
}

export interface SoundProfile {
  frames: Frame[];
  frameRate: number;
  key: Key;
  chroma: number[];
  loudness: number;
  dynamics: number;
  brightness: number;
  texture: number;
  pulse: number;
  pulseConfidence: number;
  density: number;
  bands: Bands;
}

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

interface RawFrame {
  rms: number;
  brightness: number;
  texture: number;
  flux: number;
  onset: number;
  chroma: number[];
  power: number[];
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

const BASS_MIN_HZ = 20;
const BASS_MAX_HZ = 250;
const MID_MAX_HZ = 2000;
const BAND_RANGE_DB = 48;
const MIN_ONSET_STRENGTH = 0.04;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function toMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const out = new Float32Array(channels[0].length);
  for (const ch of channels) for (let i = 0; i < out.length; i++) out[i] += ch[i] / channels.length;
  return out;
}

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

  const bandOfBin = new Int8Array(bins).fill(-1);
  for (let b = 1; b < bins; b++) {
    const f = b * binHz;
    if (f >= BASS_MIN_HZ) bandOfBin[b] = f < BASS_MAX_HZ ? 0 : f < MID_MAX_HZ ? 1 : 2;
  }

  const total = Math.max(1, Math.floor((samples.length - FRAME) / HOP));
  const raw: RawFrame[] = [];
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
    const power = [0, 0, 0];
    for (let b = 1; b < bins; b++) {
      const m = Math.hypot(re[b], im[b]);
      mag[b] = m;
      sum += m;
      weighted += m * b * binHz;
      logSum += Math.log(m + 1e-12);
      const diff = m - prevMag[b];
      if (diff > 0) flux += diff;
      if (pitchOfBin[b] >= 0) chroma[pitchOfBin[b]] += m * m;
      if (bandOfBin[b] >= 0) power[bandOfBin[b]] += m * m;
    }
    prevMag = mag;
    const mean = sum / (bins - 1);
    const chromaSum = chroma.reduce((s, v) => s + v, 0) || 1;
    raw.push({
      rms: Math.sqrt(energy / FRAME),
      brightness: sum ? weighted / sum : 0,
      texture: mean > 1e-9 ? Math.exp(logSum / (bins - 1)) / mean : 0,
      flux,
      onset: sum > 1e-9 ? flux / sum : 0,
      chroma: chroma.map((v) => v / chromaSum),
      power,
    });

    if (f % 48 === 47) {
      onProgress?.(f / total);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  onProgress?.(1);

  const rmsValues = raw.map((fr) => fr.rms);
  const loudPeak = percentile(rmsValues, 0.98) || 1;
  const fluxPeak = percentile(raw.map((fr) => fr.flux), 0.98) || 1;
  const powerPeak = percentile(raw.map((fr) => fr.power[0] + fr.power[1] + fr.power[2]), 0.98);
  const level = (power: number) => (power > 0 && powerPeak > 1e-9 ? clamp01(1 + (10 * Math.log10(power / powerPeak)) / BAND_RANGE_DB) : 0);
  const nyquist = sampleRate / 2;
  const frames: Frame[] = raw.map((fr) => ({
    rms: clamp01(fr.rms / loudPeak),
    brightness: clamp01(Math.log2(1 + fr.brightness) / Math.log2(1 + nyquist * 0.35)),
    texture: clamp01(fr.texture * 3),
    flux: clamp01(fr.flux / fluxPeak),
    chroma: fr.chroma,
    bass: level(fr.power[0]),
    mid: level(fr.power[1]),
    treble: level(fr.power[2]),
  }));

  const chroma = new Array(12).fill(0);
  for (const fr of frames) for (let i = 0; i < 12; i++) chroma[i] += fr.chroma[i] * (0.2 + fr.rms);
  const chromaTotal = chroma.reduce((s, v) => s + v, 0) || 1;
  const meanChroma = chroma.map((v) => v / chromaTotal);

  const db = rmsValues.map((v) => 20 * Math.log10(v + 1e-6));
  const dynamics = clamp01((percentile(db, 0.95) - percentile(db, 0.15)) / 24);
  const loudness = clamp01((percentile(db, 0.6) + 40) / 34);

  const rhythm = estimatePulse(frames.map((fr) => fr.flux), sampleRate / HOP);
  const hasOnsets = percentile(raw.slice(1).map((fr) => fr.onset), 0.95) >= MIN_ONSET_STRENGTH;

  const avg = (pick: (fr: Frame) => number) => frames.reduce((s, fr) => s + pick(fr), 0) / (frames.length || 1);

  return {
    frames,
    frameRate: sampleRate / HOP,
    key: detectKey(meanChroma),
    chroma: meanChroma,
    loudness,
    dynamics,
    brightness: avg((fr) => fr.brightness),
    texture: avg((fr) => fr.texture),
    pulse: hasOnsets ? rhythm.pulse : 0,
    pulseConfidence: hasOnsets ? rhythm.pulseConfidence : 0,
    density: rhythm.density,
    bands: {
      bass: avg((fr) => fr.bass),
      mid: avg((fr) => fr.mid),
      treble: avg((fr) => fr.treble),
    },
  };
}

const MIN_BPM = 60;
const MAX_BPM = 180;
const BPM_STEP = 0.25;
const PREFERRED_BPM = 110;
const MIN_PULSE_CONFIDENCE = 0.12;

function onsetEnvelope(onsets: number[], framesPerSecond: number): number[] {
  const n = onsets.length;
  const half = Math.max(1, Math.round(framesPerSecond / 2));
  const prefix = [0];
  for (const v of onsets) prefix.push(prefix[prefix.length - 1] + v);
  const peaks = onsets.map((v, i) => {
    const from = Math.max(0, i - half);
    const to = Math.min(n, i + half + 1);
    return Math.max(0, v - (prefix[to] - prefix[from]) / (to - from));
  });
  const mean = peaks.reduce((s, v) => s + v, 0) / n;
  return peaks.map((v) => v - mean);
}

function autocorrelation(values: number[], maxLag: number): number[] {
  const n = values.length;
  const energy = values.reduce((s, v) => s + v * v, 0) / n;
  if (energy < 1e-12) return new Array(maxLag + 1).fill(0);
  return Array.from({ length: maxLag + 1 }, (_, lag) => {
    let acc = 0;
    for (let i = 0; i + lag < n; i++) acc += values[i] * values[i + lag];
    return acc / (n - lag) / energy;
  });
}

function sampleCurve(curve: number[], position: number): number {
  const i = Math.floor(position);
  const t = position - i;
  const at = (k: number) => curve[Math.max(0, Math.min(curve.length - 1, k))];
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

export function estimatePulse(onsets: number[], framesPerSecond: number): { pulse: number; pulseConfidence: number; density: number } {
  const n = onsets.length;
  if (n < 32) return { pulse: 0, pulseConfidence: 0, density: 0 };

  let peaks = 0;
  for (let i = 1; i < n - 1; i++) {
    if (onsets[i] > 0.35 && onsets[i] > onsets[i - 1] && onsets[i] >= onsets[i + 1]) peaks++;
  }
  const density = clamp01(peaks / (n / framesPerSecond) / 6);

  const maxLag = Math.floor(n / 2);
  const curve = autocorrelation(onsetEnvelope(onsets, framesPerSecond), maxLag);
  const support = (bpm: number, beats: number) => {
    const lag = (60 * framesPerSecond) / bpm;
    const count = Math.max(1, Math.min(beats, Math.floor((maxLag - 1) / lag)));
    let acc = 0;
    for (let k = 1; k <= count; k++) acc += sampleCurve(curve, k * lag);
    return acc / count;
  };
  const search = (from: number, to: number, step: number, score: (bpm: number) => number) => {
    let best = from;
    let bestScore = -Infinity;
    for (let i = 0; from + i * step <= to + 1e-9; i++) {
      const value = score(from + i * step);
      if (value > bestScore) {
        bestScore = value;
        best = from + i * step;
      }
    }
    const left = score(best - step);
    const right = score(best + step);
    const curvature = left - 2 * bestScore + right;
    const shift = curvature < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (left - right)) / curvature)) : 0;
    return Math.max(from, Math.min(to, best + shift * step));
  };

  const coarse = search(MIN_BPM, MAX_BPM, BPM_STEP, (bpm) => support(bpm, 4) * Math.exp(-0.5 * (Math.log2(bpm / PREFERRED_BPM) / 0.9) ** 2));
  const fine = search(Math.max(MIN_BPM, coarse * 0.98), Math.min(MAX_BPM, coarse * 1.02), BPM_STEP / 5, (bpm) => support(bpm, 12));
  const pulseConfidence = clamp01((support(fine, 4) - 0.05) / 0.5);
  if (pulseConfidence < MIN_PULSE_CONFIDENCE) return { pulse: 0, pulseConfidence, density };
  return { pulse: Math.round(fine * 10) / 10, pulseConfidence, density };
}
