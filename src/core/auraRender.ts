import type { AuraField, AuraFrame } from "./aura";
import { contrastRatio, hexToHsl, hexToRgb, hslToHex, mixHex, relativeLuminance } from "./color";
import { seeded } from "./hash";

export type AudioSignal = AuraFrame;

export interface AuraPaintOptions {
  width: number;
  height: number;
  time: number;
  signal?: AudioSignal | null;
}

export interface AuraDrawOptions extends AuraPaintOptions {
  detail?: number;
  opacity?: number;
  grainSize?: number;
}

interface PreparedLayer {
  color: [number, number, number];
  core: [number, number, number];
  weight: number;
  depth: number;
  radius: number;
  x: number;
  y: number;
  phase: number;
  rhythm: number;
}

export interface PreparedAura {
  dark: boolean;
  surface: [number, number, number];
  layers: PreparedLayer[];
  motion: AuraField["motion"];
}

export interface AuraRenderer {
  draw(ctx: CanvasRenderingContext2D, options: AuraDrawOptions): void;
  dispose(): void;
}

export const STILL_TIME = 7.5;
export const DEFAULT_DETAIL = 26_000;
const MIN_DETAIL = 1_600;
const TEXT_CONTRAST = 4.5;
const TAU = Math.PI * 2;
const GRAIN_TILE = 128;
const GRAIN_FPS = 12;
const ENCODE_STEPS = 4096;

const clamp = (value: number, min = 0, max = 1) => (value > min ? (value < max ? value : max) : min);
const finite = (value: number) => (Number.isFinite(value) ? value : 0);

const decodeChannel = (value: number) => {
  const s = value / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const ENCODED = Uint8Array.from({ length: ENCODE_STEPS + 1 }, (_, i) => {
  const v = i / ENCODE_STEPS;
  return Math.min(255, Math.ceil((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255));
});

function vividCore(color: string, field: AuraField, dark: boolean): string {
  const { h, s, l } = hexToHsl(color);
  for (let lift = 1; lift > 0; lift -= 0.1) {
    const candidate = hslToHex({ h, s: Math.min(1, s * (1 + 0.3 * lift)), l: dark ? l + (0.86 - l) * 0.4 * lift : l - 0.06 * lift });
    const backdrop = mixHex(candidate, field.surface, field.scrim);
    if (contrastRatio(field.ink, backdrop) >= TEXT_CONTRAST && contrastRatio(field.mutedInk, backdrop) >= TEXT_CONTRAST) return candidate;
  }
  return color;
}

export function prepareAura(field: AuraField): PreparedAura {
  const dark = relativeLuminance(field.surface) < relativeLuminance(field.ink);
  const toSpace = (hex: string): [number, number, number] => {
    const { r, g, b } = hexToRgb(hex);
    return dark ? [r, g, b] : [decodeChannel(r), decodeChannel(g), decodeChannel(b)];
  };
  return {
    dark,
    surface: toSpace(field.surface),
    motion: field.motion,
    layers: field.layers.map((layer) => ({
      color: toSpace(layer.color),
      core: toSpace(vividCore(layer.color, field, dark)),
      weight: layer.weight,
      depth: layer.depth,
      radius: layer.radius,
      x: layer.x,
      y: layer.y,
      phase: layer.phase * TAU,
      rhythm: layer.rhythm,
    })),
  };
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

export function paintAura(aura: PreparedAura, { width, height, time, signal }: AuraPaintOptions, out: Uint8ClampedArray): void {
  const { motion, dark, surface } = aura;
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
  const breath = Math.sin(TAU * motion.breathRate * t);
  const pace = TAU * (0.012 + 0.034 * motion.driftSpeed);
  const sway = 0.07 + 0.07 * motion.turbulence;
  const warp = 0.05 + 0.1 * motion.turbulence + 0.045 * audio.mid;
  const ripple = 0.012 + 0.03 * motion.turbulence + 0.022 * audio.flux;

  const layers = aura.layers.map((layer, i) => {
    const near = 1 - layer.depth;
    const angle = layer.phase + pace * layer.rhythm * t;
    const turn = layer.phase * 1.7 + pace * 0.6 * t * (i % 2 ? -1 : 1);
    const stretch = 1 + 0.32 * Math.sin(angle * 0.8 + i);
    const size = layer.radius * 0.74 * (1 + 0.07 * breath * (0.6 + 0.4 * near) + 0.17 * audio.bass * (0.4 + 0.6 * near) + 0.05 * audio.rms);
    return {
      cx: (0.5 + (layer.x - 0.5) * 1.15) * spanX + sway * Math.sin(angle + layer.phase) * spanX,
      cy: (0.5 + (layer.y - 0.5) * 1.15) * spanY + sway * Math.cos(angle * 0.83 + layer.phase * 2) * spanY,
      ax: (Math.cos(turn) * stretch) / size,
      ay: (Math.sin(turn) * stretch) / size,
      bx: -Math.sin(turn) / stretch / size,
      by: Math.cos(turn) / stretch / size,
      strength: (0.75 + 0.6 * Math.sqrt(layer.weight)) * (0.92 + 0.08 * breath) * (1 + 0.25 * audio.rms),
      glow: clamp(0.25 + 0.6 * motion.glow + 0.3 * audio.treble * near + 0.08 * breath),
      color: layer.color,
      core: layer.core,
    };
  });

  const waves = [
    { fx: 2.1, fy: 3.0, speed: pace * 1.9, amount: warp, shift: 0.6 },
    { fx: 4.7, fy: -3.6, speed: -pace * 2.7, amount: warp * 0.42, shift: 2.4 },
    { fx: 8.3, fy: 6.9, speed: pace * 4.1, amount: ripple * 0.5, shift: 4.1 },
  ];
  const columns = waves.map(({ fx, speed, shift }) => {
    const table = new Float32Array(width * 2);
    for (let x = 0; x < width; x++) {
      const a = fx * ((x + 0.5) / unit) + speed * t + shift;
      table[x * 2] = Math.sin(a);
      table[x * 2 + 1] = Math.cos(a);
    }
    return table;
  });

  const [sr, sg, sb] = surface;
  const count = layers.length;
  let p = 0;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / unit;
    const edgeY = (y + 0.5) / height - 0.5;
    const rows = waves.map(({ fy }) => [Math.sin(fy * v), Math.cos(fy * v)]);
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / unit;
      let wx = u;
      let wy = v;
      for (let k = 0; k < waves.length; k++) {
        const s = columns[k][x * 2];
        const c = columns[k][x * 2 + 1];
        const [rs, rc] = rows[k];
        const { amount } = waves[k];
        wx += amount * (s * rc + c * rs);
        wy += amount * (c * rc - s * rs);
      }
      const edgeX = (x + 0.5) / width - 0.5;
      const edge = edgeX * edgeX + edgeY * edgeY;
      let empty = 1;
      let total = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let i = 0; i < count; i++) {
        const layer = layers[i];
        const dx = wx - layer.cx;
        const dy = wy - layer.cy;
        const a = dx * layer.ax + dy * layer.ay;
        const c = dx * layer.bx + dy * layer.by;
        const fall = 1 - (a * a + c * c) * 0.25;
        if (fall <= 0) continue;
        const soft = fall * fall * fall * fall;
        const reach = soft * layer.strength;
        const weight = reach * reach * reach;
        const core = soft * soft * layer.glow;
        empty *= 1 - (reach < 1 ? reach : 1) * 0.94;
        r += weight * (layer.color[0] + (layer.core[0] - layer.color[0]) * core);
        g += weight * (layer.color[1] + (layer.core[1] - layer.color[1]) * core);
        b += weight * (layer.color[2] + (layer.core[2] - layer.color[2]) * core);
        total += weight;
      }
      const cover = (1 - empty) * (1 - 2.2 * edge * edge);
      const k = total > 0 ? cover / total : 0;
      const rest = total > 0 ? 1 - cover : 1;
      r = r * k + sr * rest;
      g = g * k + sg * rest;
      b = b * k + sb * rest;
      if (dark) {
        out[p] = Math.floor(r);
        out[p + 1] = Math.floor(g);
        out[p + 2] = Math.floor(b);
      } else {
        out[p] = ENCODED[Math.ceil(clamp(r) * ENCODE_STEPS)];
        out[p + 1] = ENCODED[Math.ceil(clamp(g) * ENCODE_STEPS)];
        out[p + 2] = ENCODED[Math.ceil(clamp(b) * ENCODE_STEPS)];
      }
      out[p + 3] = 255;
      p += 4;
    }
  }
}

export function detailSize(width: number, height: number, detail = DEFAULT_DETAIL): { width: number; height: number } {
  const scale = Math.min(1, Math.sqrt(Math.max(MIN_DETAIL, detail) / Math.max(1, width * height)));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function paintGrain(out: Uint8ClampedArray, dark: boolean): void {
  const random = seeded(4_711);
  const tone = dark ? 0 : 255;
  for (let i = 0; i < out.length; i += 4) {
    out[i] = out[i + 1] = out[i + 2] = tone;
    out[i + 3] = Math.floor(random() * 255);
  }
}

const createDomCanvas = () => document.createElement("canvas");

export function createAuraRenderer(field: AuraField, createCanvas: () => HTMLCanvasElement = createDomCanvas): AuraRenderer {
  const aura = prepareAura(field);
  let buffer: HTMLCanvasElement | null = null;
  let grain: HTMLCanvasElement | null = null;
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

  const grainTile = () => {
    if (grain) return grain;
    grain = createCanvas();
    grain.width = grain.height = GRAIN_TILE;
    const ctx = grain.getContext("2d")!;
    const tile = ctx.createImageData(GRAIN_TILE, GRAIN_TILE);
    paintGrain(tile.data, aura.dark);
    ctx.putImageData(tile, 0, 0);
    return grain;
  };

  return {
    draw(ctx, { width, height, time, signal, detail, grainSize = 1, opacity = 1 }) {
      if (!(width >= 1) || !(height >= 1)) return;
      const size = detailSize(width, height, detail);
      const target = colorBuffer(size.width, size.height);
      paintAura(aura, { ...size, time, signal }, target.image.data);
      target.canvas.getContext("2d")!.putImageData(target.image, 0, 0);

      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = clamp(opacity);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "medium";
      ctx.drawImage(target.canvas, 0, 0, width, height);

      const strength = 0.025 + 0.075 * clamp(aura.motion.grain);
      const pattern = ctx.createPattern(grainTile(), "repeat");
      if (pattern) {
        const step = Math.floor(finite(time) * GRAIN_FPS);
        const random = seeded(step + 1);
        const dx = Math.floor(random() * GRAIN_TILE);
        const dy = Math.floor(random() * GRAIN_TILE);
        const scale = Math.max(1, grainSize);
        ctx.globalAlpha = strength * clamp(opacity);
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = pattern;
        ctx.scale(scale, scale);
        ctx.translate(-dx, -dy);
        ctx.fillRect(dx, dy, width / scale, height / scale);
      }
      ctx.restore();
    },
    dispose() {
      for (const canvas of [buffer, grain]) if (canvas) canvas.width = canvas.height = 0;
      buffer = grain = null;
      image = null;
    },
  };
}
