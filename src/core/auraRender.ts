import type { AuraField, AuraFrame, AuraLayer } from "./aura";
import { hexToOklab, type Oklab } from "./color";
import { seeded } from "./hash";

export type AudioSignal = AuraFrame;

export interface AuraPaintOptions {
  width: number;
  height: number;
  time: number;
  signal?: AudioSignal | null;
  waves?: readonly AuraWave[];
}

export interface AuraWave {
  x: number;
  y: number;
  age: number;
  force: number;
}

export interface AuraDrawOptions extends AuraPaintOptions {
  detail?: number;
  grainTime?: number;
  grainSize?: number;
  share?: number;
}

export interface PreparedLayer {
  key: string;
  color: Oklab;
  strength: number;
  depth: number;
  radius: number;
  sway: number;
  x: number;
  y: number;
  phase: number;
  rhythm: number;
  spin: number;
  skew: number;
}

export interface PreparedAura {
  surface: Oklab;
  radiance: number;
  layers: PreparedLayer[];
  motion: AuraField["motion"];
  breath: number;
  drift: number;
}

export type AuraWashOptions = Omit<AuraDrawOptions, "grainTime" | "grainSize" | "share">;
export type AuraGrainOptions = Pick<AuraDrawOptions, "width" | "height" | "grainTime" | "grainSize" | "share">;

export interface AuraRenderer {
  wash(ctx: CanvasRenderingContext2D, options: AuraWashOptions): void;
  grain(ctx: CanvasRenderingContext2D, options: AuraGrainOptions): void;
  draw(ctx: CanvasRenderingContext2D, options: AuraDrawOptions): void;
  dispose(): void;
}

export const STILL_TIME = 7.5;
export const DEFAULT_DETAIL = 20_000;
const MIN_DETAIL = 1_600;
const TAU = Math.PI * 2;
export const GRAIN_TILE = 256;
const GRAIN_REVERSE = 0.1;
const GRAIN_FPS = 12;
const GRAIN_CLUMP = 3;
export const GRAIN_PEAK = 0.36;
const PRESENCE = { core: { strength: 0.3, sway: 0.3 }, halo: { strength: 0.02, sway: 0.6 }, veil: { strength: -0.12, sway: 1 } };
const ENCODE_STEPS = 8192;
export const WAVE_SECONDS = 1.1;

const clamp = (value: number, min = 0, max = 1) => (value > min ? (value < max ? value : max) : min);
const finite = (value: number) => (Number.isFinite(value) ? value : 0);

const smooth = (value: number) => value * value * (3 - 2 * value);

const ENCODED = Uint8Array.from({ length: ENCODE_STEPS + 1 }, (_, i) => {
  const v = i / ENCODE_STEPS;
  return Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255);
});

const encodeLinear = (value: number) => ENCODED[Math.round(clamp(value) * ENCODE_STEPS)];

export const driftPace = (motion: AuraField["motion"]) => TAU * (0.012 + 0.034 * motion.driftSpeed);
export const breathPace = (motion: AuraField["motion"]) => TAU * motion.breathRate;

export function prepareLayer(layer: AuraLayer, index = 0): PreparedLayer {
  return {
    key: layer.key,
    color: hexToOklab(layer.color),
    strength: 0.95 + 0.25 * Math.sqrt(layer.weight) + PRESENCE[layer.role].strength,
    sway: PRESENCE[layer.role].sway,
    depth: layer.depth,
    radius: layer.radius,
    x: layer.x,
    y: layer.y,
    phase: layer.phase * TAU,
    rhythm: layer.rhythm,
    spin: index % 2 ? -1 : 1,
    skew: index,
  };
}

export function prepareAura(field: AuraField): PreparedAura {
  return { surface: hexToOklab(field.surface), radiance: field.polarity === "radiant" ? 1 : 0, motion: { ...field.motion }, layers: field.layers.map(prepareLayer), breath: 0, drift: 0 };
}

function range(values: number[]): { low: number; span: number } {
  const sorted = [...values].sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length * 0.1)];
  const high = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  return { low, span: Math.max(0.05, high - low) };
}

export function createAudioSampler({ frames, frameRate }: Pick<AuraField, "frames" | "frameRate">): (time: number | null) => AudioSignal | null {
  if (!frames.length || !(frameRate > 0)) return () => null;
  const names = ["rms", "bass", "mid", "treble", "flux"] as const;
  const scales = Object.fromEntries(names.map((name) => [name, range(frames.map((frame) => frame[name]))])) as Record<keyof AuraFrame, { low: number; span: number }>;
  const last = frames.length - 1;
  return (time) => {
    if (time === null || !Number.isFinite(time) || time < 0) return null;
    const position = Math.min(last, time * frameRate);
    const read = (name: keyof AuraFrame) => {
      let sum = 0;
      let total = 0;
      for (let offset = -2; offset <= 2; offset++) {
        const at = clamp(position + offset * 0.75, 0, last);
        const index = Math.floor(at);
        const next = Math.min(last, index + 1);
        const value = frames[index][name] + (frames[next][name] - frames[index][name]) * (at - index);
        const weight = 3 - Math.abs(offset);
        sum += value * weight;
        total += weight;
      }
      return clamp((sum / total - scales[name].low) / scales[name].span);
    };
    return { rms: read("rms"), bass: read("bass"), mid: read("mid"), treble: read("treble"), flux: read("flux") };
  };
}

export function scaleSignal(signal: AudioSignal | null, amount: number): AudioSignal | null {
  if (!signal || amount <= 0) return null;
  const k = clamp(amount);
  return { rms: signal.rms * k, bass: signal.bass * k, mid: signal.mid * k, treble: signal.treble * k, flux: signal.flux * k };
}

export function paintAura(aura: PreparedAura, { width, height, time, signal, waves: pulses = [] }: AuraPaintOptions, out: Uint8ClampedArray): void {
  const { motion, surface } = aura;
  const t = finite(time);
  const audio = {
    rms: clamp(finite(signal?.rms ?? 0)),
    bass: clamp(finite(signal?.bass ?? 0)),
    mid: clamp(finite(signal?.mid ?? 0)),
    treble: clamp(finite(signal?.treble ?? 0)),
    flux: clamp(finite(signal?.flux ?? 0)),
  };

  const unit = Math.sqrt(width * height);
  const spanX = width / unit;
  const spanY = height / unit;
  const breath = Math.sin(breathPace(motion) * t + aura.breath);
  const drift = driftPace(motion) * t + aura.drift;
  const sway = 0.05 + 0.06 * motion.turbulence;
  const warp = 0.05 + 0.1 * motion.turbulence + 0.045 * audio.mid;
  const ripple = 0.012 + 0.03 * motion.turbulence + 0.022 * audio.flux;

  const layers = aura.layers.map((layer) => {
    const near = 1 - layer.depth;
    const angle = layer.phase + drift * layer.rhythm;
    const turn = layer.phase * 1.7 + drift * 0.6 * layer.spin;
    const stretch = 1 + 0.26 * layer.sway * Math.sin(angle * 0.8 + layer.skew);
    const size = Math.max(0.02, layer.radius) * 0.74 * (1 + 0.05 * breath * (2.2 - layer.sway) + 0.17 * audio.bass * (0.4 + 0.6 * near) + 0.05 * audio.rms);
    return {
      cx: (0.5 + (layer.x - 0.5) * 1.1) * spanX + sway * layer.sway * Math.sin(angle + layer.phase) * spanX,
      cy: (0.5 + (layer.y - 0.5) * 1.1) * spanY + sway * layer.sway * Math.cos(angle * 0.83 + layer.phase * 2) * spanY,
      ax: (Math.cos(turn) * stretch) / size,
      ay: (Math.sin(turn) * stretch) / size,
      bx: -Math.sin(turn) / stretch / size,
      by: Math.cos(turn) / stretch / size,
      strength: layer.strength * (0.8 + 0.3 * motion.glow + 0.06 * breath) * (1 + 0.25 * audio.rms + 0.3 * audio.treble * near),
      color: layer.color,
    };
  });

  const waves = [
    { fx: 2.1, fy: 3.0, speed: drift * 1.9, amount: warp, shift: 0.6 },
    { fx: 4.7, fy: -3.6, speed: -drift * 2.7, amount: warp * 0.42, shift: 2.4 },
    { fx: 8.3, fy: 6.9, speed: drift * 4.1, amount: ripple * 0.5, shift: 4.1 },
  ];
  const columns = waves.map(({ fx, speed, shift }) => {
    const table = new Float32Array(width * 2);
    for (let x = 0; x < width; x++) {
      const a = fx * ((x + 0.5) / unit) + speed + shift;
      table[x * 2] = Math.sin(a);
      table[x * 2 + 1] = Math.cos(a);
    }
    return table;
  });

  const rings = pulses
    .filter(({ age }) => age > 0 && age < WAVE_SECONDS)
    .map(({ x, y, age, force }) => {
      const life = age / WAVE_SECONDS;
      return { x: x * spanX, y: y * spanY, radius: 1.35 * (1 - (1 - life) ** 2), width: 0.12 + 0.16 * life, force: force * Math.min(1, life * 6) * (1 - smooth(life)) };
    });

  const [sl, sa, sb] = surface;
  const count = layers.length;
  let p = 0;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / unit;
    const rows = waves.map(({ fy }) => [Math.sin(fy * v), Math.cos(fy * v)]);
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / unit;
      let wx = u;
      let wy = v;
      let flare = 0;
      let cloud = 0;
      for (let k = 0; k < 3; k++) {
        const table = columns[k];
        const row = rows[k];
        const s = table[x * 2];
        const c = table[x * 2 + 1];
        const amount = waves[k].amount;
        if (k === 1) cloud = 0.035 * (1 + s * row[1] + c * row[0]);
        wx += amount * (s * row[1] + c * row[0]);
        wy += amount * (c * row[1] - s * row[0]);
      }
      for (const ring of rings) {
        const dx = u - ring.x;
        const dy = v - ring.y;
        const distance = Math.sqrt(dx * dx + dy * dy) + 1e-6;
        const offset = (distance - ring.radius) / ring.width;
        if (offset > 3 || offset < -3) continue;
        const crest = Math.exp(-offset * offset) * ring.force;
        wx -= (dx / distance) * crest * 0.12;
        wy -= (dy / distance) * crest * 0.12;
        flare += crest;
      }
      const edge = ((x + 0.5) / width - 0.5) ** 2 + ((y + 0.5) / height - 0.5) ** 2;
      let total = 0.03 + 4.2 * edge * edge + cloud;
      let l = sl * total;
      let a = sa * total;
      let b = sb * total;
      for (let i = 0; i < count; i++) {
        const layer = layers[i];
        const dx = wx - layer.cx;
        const dy = wy - layer.cy;
        const along = dx * layer.ax + dy * layer.ay;
        const across = dx * layer.bx + dy * layer.by;
        const fall = 1 - (along * along + across * across) * 0.2;
        if (fall <= 0) continue;
        const reach = fall * fall * layer.strength * (1 + 0.6 * flare);
        const weight = reach * reach * reach;
        const color = layer.color;
        l += weight * color[0];
        a += weight * color[1];
        b += weight * color[2];
        total += weight;
      }
      l /= total;
      a /= total;
      b /= total;
      const c1 = l + 0.3963377774 * a + 0.2158037573 * b;
      const c2 = l - 0.1055613458 * a - 0.0638541728 * b;
      const c3 = l - 0.0894841775 * a - 1.291485548 * b;
      const r1 = c1 * c1 * c1;
      const r2 = c2 * c2 * c2;
      const r3 = c3 * c3 * c3;
      out[p] = encodeLinear(4.0767416621 * r1 - 3.3077115913 * r2 + 0.2309699292 * r3);
      out[p + 1] = encodeLinear(-1.2684380046 * r1 + 2.6097574011 * r2 - 0.3413193965 * r3);
      out[p + 2] = encodeLinear(-0.0041960863 * r1 - 0.7034186147 * r2 + 1.707614701 * r3);
      out[p + 3] = 255;
      p += 4;
    }
  }
}

export function detailSize(width: number, height: number, detail = DEFAULT_DETAIL): { width: number; height: number } {
  const scale = Math.min(1, Math.sqrt(Math.max(MIN_DETAIL, detail) / Math.max(1, width * height)));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function paintGrain(out: Uint8ClampedArray, size: number, radiant: boolean): void {
  const random = seeded(radiant ? 9_113 : 4_711);
  const raw = Float32Array.from({ length: size * size }, () => random() + random() - 1);
  const cells = Math.ceil(size / GRAIN_CLUMP);
  const clumps = Float32Array.from({ length: cells * cells }, () => random() * 2 - 1);
  const clumpAt = (x: number, y: number) => clumps[(y % cells) * cells + (x % cells)];
  for (let y = 0; y < size; y++) {
    const v = (y * cells) / size;
    const row = Math.floor(v);
    const down = smooth(v - row);
    for (let x = 0; x < size; x++) {
      const at = y * size + x;
      const right = y * size + ((x + 1) % size);
      const below = ((y + 1) % size) * size + x;
      const u = (x * cells) / size;
      const column = Math.floor(u);
      const across = smooth(u - column);
      const upper = clumpAt(column, row) * (1 - across) + clumpAt(column + 1, row) * across;
      const lower = clumpAt(column, row + 1) * (1 - across) + clumpAt(column + 1, row + 1) * across;
      const clump = upper * (1 - down) + lower * down;
      const value = raw[at] * 0.62 + raw[right] * 0.26 + raw[below] * 0.26 + clump * 0.24;
      const favored = radiant ? value > 0 : value < 0;
      const strength = Math.min(1, Math.abs(value) * 1.35) * (favored ? 1 : GRAIN_REVERSE);
      out[at * 4] = out[at * 4 + 1] = out[at * 4 + 2] = value > 0 ? 255 : 0;
      out[at * 4 + 3] = Math.round(255 * strength);
    }
  }
}

export function paintFilm(out: Uint8ClampedArray, size: number): void {
  const bright = new Uint8ClampedArray(out.length);
  paintGrain(out, size, false);
  paintGrain(bright, size, true);
  for (let i = 0; i < bright.length; i += 4) {
    if (out[i] !== 255) continue;
    out[i] = out[i + 1] = out[i + 2] = bright[i];
    out[i + 3] = bright[i + 3];
  }
}

const createDomCanvas = () => document.createElement("canvas");

export function createAuraRenderer(aura: PreparedAura, createCanvas: () => HTMLCanvasElement = createDomCanvas): AuraRenderer {
  let buffer: HTMLCanvasElement | null = null;
  const grains: (HTMLCanvasElement | null)[] = [null, null];
  let image: ImageData | null = null;

  const colorBuffer = (width: number, height: number) => {
    buffer ??= createCanvas();
    if (buffer.width !== width || buffer.height !== height || !image) {
      buffer.width = width;
      buffer.height = height;
      image = buffer.getContext("2d")!.createImageData(width, height);
    }
    return { canvas: buffer, image };
  };

  const grainTile = (radiant: boolean) => {
    const index = radiant ? 1 : 0;
    const known = grains[index];
    if (known) return known;
    const grain = createCanvas();
    grain.width = grain.height = GRAIN_TILE;
    const ctx = grain.getContext("2d")!;
    const tile = ctx.createImageData(GRAIN_TILE, GRAIN_TILE);
    paintGrain(tile.data, GRAIN_TILE, radiant);
    ctx.putImageData(tile, 0, 0);
    grains[index] = grain;
    return grain;
  };

  const wash = (ctx: CanvasRenderingContext2D, { width, height, time, signal, waves, detail }: AuraWashOptions) => {
    const size = detailSize(width, height, detail);
    const target = colorBuffer(size.width, size.height);
    paintAura(aura, { ...size, time, signal, waves }, target.image.data);
    target.canvas.getContext("2d")!.putImageData(target.image, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "medium";
    ctx.drawImage(target.canvas, 0, 0, width, height);
    ctx.restore();
  };

  const grain = (ctx: CanvasRenderingContext2D, { width, height, grainTime = 0, grainSize = 1, share: amount = 1 }: AuraGrainOptions) => {
    const strength = amount * GRAIN_PEAK * (0.62 + 0.38 * clamp(aura.motion.grain));
    const random = seeded(Math.floor(finite(grainTime) * GRAIN_FPS) + 1);
    const dx = Math.floor(random() * GRAIN_TILE);
    const dy = Math.floor(random() * GRAIN_TILE);
    const scale = Math.max(1, grainSize);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.scale(scale, scale);
    ctx.translate(-dx, -dy);
    for (const [radiant, share] of [[false, 1 - aura.radiance], [true, aura.radiance]] as const) {
      const pattern = share > 0.01 ? ctx.createPattern(grainTile(radiant), "repeat") : null;
      if (!pattern) continue;
      ctx.globalAlpha = strength * clamp(share);
      ctx.fillStyle = pattern;
      ctx.fillRect(dx, dy, width / scale, height / scale);
    }
    ctx.restore();
  };

  return {
    wash,
    grain,
    draw(ctx, options) {
      if (!(options.width >= 1) || !(options.height >= 1)) return;
      wash(ctx, options);
      grain(ctx, { ...options, grainTime: options.grainTime ?? options.time });
    },
    dispose() {
      for (const canvas of [buffer, ...grains]) if (canvas) canvas.width = canvas.height = 0;
      buffer = grains[0] = grains[1] = null;
      image = null;
    },
  };
}
