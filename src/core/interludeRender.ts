import type { AuraField } from "./aura";
import { createAuraRenderer, prepareAura, prepareLayer, STILL_TIME, type PreparedAura, type PreparedLayer } from "./auraRender";
import { hexToOklab, type Oklab } from "./color";
import { hashString, seeded } from "./hash";

export interface StopFrame {
  index: number;
  time: number;
}

export interface InterludeScene {
  width: number;
  height: number;
  ratio: number;
  bodies: number;
  field: AuraField | null;
  hues: readonly string[];
  ink: string;
  time: number;
  readyAt: number | null;
  origin?: { field: AuraField; hues: readonly string[]; share: number } | null;
}

export interface InterludeRenderer {
  draw(ctx: CanvasRenderingContext2D, scene: InterludeScene): void;
  dispose(): void;
}

interface Point {
  x: number;
  y: number;
}

interface Ring extends Point {
  radius: number;
  start: number;
  sweep: number;
}

const TAU = Math.PI * 2;
const FILM_RATE = 24;
const HOLDS = [2, 2, 3, 2, 2, 3];
const HOLD_TICKS = HOLDS.reduce((sum, hold) => sum + hold, 0);
const APPROACH_SECONDS = 1.2;
const FUSE_SECONDS = 1.35;
const HOLD_SECONDS = 0.4;
const CLOSED = 0.92;
const APPROACH = 0.5;
const LINGER = 0.12;
const BED = 0.5;
const CENTER = 0.42;
const REGISTER = 1.5;
const SEGMENTS = 72;
const PRESSURE_SPAN = 9;
export const INTERLUDE_SECONDS = APPROACH_SECONDS + FUSE_SECONDS + HOLD_SECONDS;
export const STILL_SCENE = { time: APPROACH_SECONDS, readyAt: null };

const STAGE = [
  { reach: 0, turns: 0, radius: 0.34, start: -Math.PI / 2 },
  { reach: 0.34, turns: 1, radius: 0.32, start: Math.PI },
  { reach: 0.33, turns: 2 / 3, radius: 0.27, start: -Math.PI / 2 },
];

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => {
  const v = clamp(value);
  return v * v * (3 - 2 * v);
};
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
const blend = (from: Oklab, to: Oklab, amount: number): Oklab => [mix(from[0], to[0], amount), mix(from[1], to[1], amount), mix(from[2], to[2], amount)];

export function stopFrame(seconds: number): StopFrame {
  const ticks = Math.max(0, Math.floor(seconds * FILM_RATE + 1e-6));
  let index = Math.floor(ticks / HOLD_TICKS) * HOLDS.length;
  let start = ticks - (ticks % HOLD_TICKS);
  for (const hold of HOLDS) {
    if (start + hold > ticks) break;
    start += hold;
    index++;
  }
  return { index, time: start / FILM_RATE };
}

function approachAt(time: number): number {
  const arrived = APPROACH * (1 - (1 - clamp(time / APPROACH_SECONDS)) ** 2);
  return arrived + LINGER * (1 - Math.exp(-Math.max(0, time - APPROACH_SECONDS) / 2));
}

export function gatherAt(time: number, readyAt: number | null): number {
  if (readyAt === null) return approachAt(time);
  const from = Math.max(APPROACH_SECONDS, readyAt);
  if (time <= from) return approachAt(time);
  return mix(approachAt(from), 1, ease((time - from) / FUSE_SECONDS));
}

export const fusedAt = (readyAt: number) => Math.max(APPROACH_SECONDS, readyAt) + FUSE_SECONDS + HOLD_SECONDS;
export const pulseAt = (time: number, readyAt: number | null) => (readyAt === null ? 1 : 1 + 0.03 * Math.sin(Math.PI * clamp((time - fusedAt(readyAt) + HOLD_SECONDS) / HOLD_SECONDS)));

const stageOf = (bodies: number) => STAGE[Math.max(1, Math.min(STAGE.length, bodies)) - 1];
const dice = (index: number, name: string) => seeded(hashString(`quadro:${name}:${index}`));

export function poleOf(body: number, bodies: number, gather: number, time: number, center = CENTER): Point {
  const { reach, turns, start } = stageOf(bodies);
  const settled = ease((gather - 0.62) / 0.38);
  const angle = start + (TAU * body) / Math.max(1, bodies) + TAU * turns * gather ** 1.5 + (1 - settled) * Math.sin(time * 0.9 + body) * 0.18;
  const distance = reach * (1 - gather) ** 0.8 * (1 - 0.25 * ease(gather * 2));
  return { x: 0.5 + Math.cos(angle) * distance, y: center + Math.sin(angle) * distance * 0.72 };
}

export function bodiesAt(field: AuraField, hues: readonly string[], gather: number, { index, time }: StopFrame, center = CENTER): PreparedLayer[] {
  const bodies = Math.max(1, hues.length);
  const { radius } = stageOf(bodies);
  const home = ease((gather - 0.5) / 0.46);
  const tinted = ease((gather - 0.48) / 0.5);
  const gathered = 1 + 0.24 * ease(gather / 0.5) * (1 - home);
  const seen = new Array<number>(bodies).fill(0);
  const random = dice(index, "corpo");
  return field.layers.map((layer, position) => {
    const final = prepareLayer(layer, position);
    const body = Math.min(bodies - 1, layer.track);
    const rank = seen[body]++;
    const pole = poleOf(body, bodies, gather, time, center);
    const lean = rank ? layer.phase * TAU + rank * 2.4 : 0;
    const apart = rank ? 0.07 : 0;
    const wobble = 1 + (random() - 0.5) * 0.09 + 0.05 * Math.sin(time * 2.4 + body * 2);
    const hue = hexToOklab(hues[body] ?? layer.color);
    const loose = mix(1, 0.25, home);
    return {
      ...final,
      color: blend(rank ? blend(hue, final.color, 0.45) : hue, final.color, tinted),
      strength: mix(rank ? 1 : 1.22, final.strength, home),
      sway: final.sway * home,
      radius: mix(radius * (rank ? 0.78 : 1), final.radius, home) * gathered * (1 + (wobble - 1) * loose),
      x: mix(pole.x + Math.cos(lean) * apart, final.x, home) + (random() - 0.5) * 0.014 * loose,
      y: mix(pole.y + Math.sin(lean) * apart, final.y, home) + (random() - 0.5) * 0.014 * loose,
      phase: final.phase + (random() - 0.5) * 0.3 * loose,
    };
  });
}

export function stageAura(aura: PreparedAura, field: AuraField, hues: readonly string[], gather: number, stop: StopFrame, center = CENTER): void {
  const base = prepareAura(field);
  const bed = hexToOklab((field.layers.find(({ role }) => role === "veil") ?? field.layers[0]).color);
  const rough = mix(1, field.motion.turbulence, ease((gather - 0.6) / 0.4));
  Object.assign(aura, base, {
    surface: blend(bed, base.surface, 1 - BED * (1 - ease((gather - 0.7) / 0.3))),
    layers: bodiesAt(field, hues, gather, stop, center),
    motion: { ...field.motion, turbulence: Math.max(rough, field.motion.turbulence) },
  });
}

export function blendAura(aura: PreparedAura, from: PreparedAura, share: number): void {
  if (from.layers.length !== aura.layers.length) return;
  aura.surface = blend(from.surface, aura.surface, share);
  aura.radiance = mix(from.radiance, aura.radiance, share);
  for (const name of Object.keys(aura.motion) as (keyof typeof aura.motion)[]) aura.motion[name] = mix(from.motion[name], aura.motion[name], share);
  aura.layers = aura.layers.map((layer, i) => {
    const before = from.layers[i];
    const { color, strength, depth, radius, sway, x, y, phase, rhythm } = layer;
    return {
      ...layer,
      color: blend(before.color, color, share),
      strength: mix(before.strength, strength, share),
      depth: mix(before.depth, depth, share),
      radius: mix(before.radius, radius, share),
      sway: mix(before.sway, sway, share),
      x: mix(before.x, x, share),
      y: mix(before.y, y, share),
      phase: mix(before.phase, phase, share),
      rhythm: mix(before.rhythm, rhythm, share),
    };
  });
}

export function ringsAt(bodies: number, gather: number, time: number): Ring[] {
  const { start } = stageOf(bodies);
  const closed = ease(gather / CLOSED);
  const sweep = TAU * mix(0.22, 1, closed);
  if (bodies < 2) {
    return [
      { x: 0, y: 0, radius: mix(1.22, 1, closed), start: start + time * 0.5, sweep },
      { x: 0, y: 0, radius: mix(0.66, 1, closed), start: start + Math.PI - time * 0.35, sweep },
    ];
  }
  const { turns } = stageOf(bodies);
  const reach = bodies === 2 ? mix(1.1, 0.42, ease(gather)) : mix(1, 0.42, ease(gather));
  return Array.from({ length: bodies }, (_, i) => {
    const angle = start + (TAU * i) / bodies + TAU * turns * gather ** 1.5;
    return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach * (bodies === 2 ? 0.72 : 1), radius: bodies === 2 ? 0.86 : 0.7, start: angle + Math.PI + time * 0.3, sweep };
  });
}

export function etchRing(ctx: CanvasRenderingContext2D, ring: Ring, center: Point, unit: number, ratio: number, random: () => number): void {
  const count = Math.max(6, Math.round((SEGMENTS * ring.sweep) / TAU));
  const waves = [3, 5, 9].map((turns, i) => ({ turns, phase: random() * TAU, depth: 0.007 / (i + 1) }));
  const pointAt = (step: number) => {
    const angle = ring.start + (ring.sweep * step) / count;
    const radius = unit * ring.radius * (1 + waves.reduce((sum, { turns, phase, depth }) => sum + Math.sin(angle * turns + phase) * depth, 0));
    return { x: center.x + ring.x * unit + Math.cos(angle) * radius, y: center.y + ring.y * unit + Math.sin(angle) * radius };
  };
  for (let from = 0; from < count; from += PRESSURE_SPAN) {
    const to = Math.min(count, from + PRESSURE_SPAN);
    ctx.globalAlpha = 0.3 + random() * 0.24;
    ctx.lineWidth = ratio * (0.7 + random() * 0.55);
    ctx.beginPath();
    for (let step = from; step <= to; step++) {
      const { x, y } = pointAt(step);
      if (step === from) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

export function registerAt(index: number): Point {
  const random = dice(index, "registro");
  const angle = random() * TAU;
  const distance = 0.5 + random() * (REGISTER - 0.5);
  return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
}

const emptyAura = (): PreparedAura => ({ surface: [0, 0, 0], radiance: 0, layers: [], motion: { driftSpeed: 0, breathRate: 0, turbulence: 0, glow: 0, grain: 0 }, breath: 0, drift: 0 });

export function createInterludeRenderer(createCanvas?: () => HTMLCanvasElement): InterludeRenderer {
  const aura = emptyAura();
  const before = emptyAura();
  const light = createAuraRenderer(aura, createCanvas);

  return {
    draw(ctx, { width, height, ratio, bodies, field, hues, ink, time, readyAt, origin }) {
      const stop = stopFrame(time);
      const gather = readyAt !== null && time >= fusedAt(readyAt) ? 1 : gatherAt(stop.time, readyAt);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, width, height);
      if (field && hues.length) {
        stageAura(aura, field, hues, gather, stop);
        if (origin && origin.share < 1) {
          stageAura(before, origin.field, origin.hues, gather, stop);
          blendAura(aura, before, ease(origin.share));
        }
        light.draw(ctx, { width, height, time: STILL_TIME + stop.index * 0.21 * (1 - 0.8 * ease(gather)), signal: null, grainTime: (stop.index + 0.5) / 12, grainSize: Math.max(1, Math.round(ratio * 0.8)) });
      }
      const shift = registerAt(stop.index);
      const strand = () => dice(stop.index, "traço");
      const shared = strand();
      ctx.save();
      ctx.translate(shift.x * ratio, shift.y * ratio);
      ctx.strokeStyle = ink;
      ctx.lineCap = "round";
      const unit = Math.min(width * 0.36, height * 0.2) * pulseAt(stop.time, readyAt);
      const center = { x: width / 2, y: height * CENTER };
      for (const ring of ringsAt(bodies, gather, stop.time)) etchRing(ctx, ring, center, unit, ratio, bodies < 2 ? strand() : shared);
      ctx.restore();
    },
    dispose: () => light.dispose(),
  };
}
