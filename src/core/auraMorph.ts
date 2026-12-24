import type { AuraField } from "./aura";
import { hexToOklab, oklabToHex, type Oklab } from "./color";
import type { Tint } from "./ink";
import { breathPace, driftPace, prepareAura, type PreparedAura, type PreparedLayer } from "./auraRender";

export const MORPH_SECONDS = 0.65;

const STIFFNESS = 10.6;
const SETTLED = 0.0004;
const MAX_GAIN = 2.2;
const CROSSING = { start: 0.3, end: 0.7, least: 0.05 };
const MOTION = ["breathRate", "driftSpeed", "turbulence", "glow", "grain"] as const;
const TINTS = ["ink", "inkSoft", "hairline", "focusRing", "shade", "glow"] as const;
const TEXT_TINTS = 4;
const SHAPE = ["strength", "depth", "radius", "sway", "x", "y"] as const;

interface Spring {
  value: number;
  speed: number;
  goal: number;
}

interface Pole {
  layer: PreparedLayer;
  chroma: Spring;
  color: Spring[];
  shape: Spring[];
  leaving: boolean;
}

export interface AuraTint extends Tint {
  surface: string;
}

export interface AuraMorph {
  readonly aura: PreparedAura;
  tint(): AuraTint;
  aim(field: AuraField): void;
  step(seconds: number, time: number): boolean;
  settle(time: number): void;
}

const spring = (value: number, goal = value): Spring => ({ value, speed: 0, goal });

function advance(item: Spring, seconds: number): boolean {
  const gap = item.value - item.goal;
  const push = item.speed + STIFFNESS * gap;
  const fade = Math.exp(-STIFFNESS * seconds);
  item.value = item.goal + (gap + push * seconds) * fade;
  item.speed = (item.speed - STIFFNESS * push * seconds) * fade;
  if (Math.abs(item.value - item.goal) > SETTLED || Math.abs(item.speed) > SETTLED * STIFFNESS) return true;
  item.value = item.goal;
  item.speed = 0;
  return false;
}

export function createAuraMorph(field: AuraField): AuraMorph {
  const aura = prepareAura(field);
  const surface = aura.surface.map((value) => spring(value));
  const motion = MOTION.map((name) => spring(aura.motion[name]));
  const radiance = spring(aura.radiance);
  const inks = TINTS.map((name) => hexToOklab(field[name]).map((value) => spring(value)));
  const poleOf = (layer: PreparedLayer): Pole => ({ layer, chroma: spring(Math.hypot(layer.color[1], layer.color[2])), color: layer.color.map((value) => spring(value)), shape: SHAPE.map((name) => spring(layer[name])), leaving: false });
  let poles = aura.layers.map(poleOf);
  let moving = false;
  let crossing: { from: number; inks: number[][] } | null = null;

  const write = () => {
    surface.forEach(({ value }, i) => (aura.surface[i] = value));
    aura.radiance = radiance.value;
    for (const { layer, color, chroma, shape } of poles) {
      const [l, a, b] = color.map(({ value }) => value);
      const kept = Math.hypot(a, b);
      const gain = moving && kept > 1e-4 ? Math.min(MAX_GAIN, Math.max(1, chroma.value / kept)) : 1;
      layer.color[0] = l;
      layer.color[1] = a * gain;
      layer.color[2] = b * gain;
      SHAPE.forEach((name, i) => (layer[name] = shape[i].value));
    }
    aura.layers = poles.map((pole) => pole.layer);
  };

  const cross = () => {
    if (!crossing) return;
    const progress = (radiance.value - crossing.from) / (radiance.goal - crossing.from);
    const t = Math.max(0, Math.min(1, (progress - CROSSING.start) / (CROSSING.end - CROSSING.start)));
    const share = t * t * (3 - 2 * t);
    const { inks: origin } = crossing;
    inks.slice(0, TEXT_TINTS).forEach((ink, i) =>
      ink.forEach((item, k) => {
        item.value = origin[i][k] + (item.goal - origin[i][k]) * share;
        item.speed = 0;
      }),
    );
    if (share === 1) crossing = null;
  };

  const steer = (time: number, change: () => boolean) => {
    const before = [breathPace(aura.motion), driftPace(aura.motion)];
    const active = change();
    MOTION.forEach((name, i) => (aura.motion[name] = motion[i].value));
    aura.breath += (before[0] - breathPace(aura.motion)) * time;
    aura.drift += (before[1] - driftPace(aura.motion)) * time;
    return active;
  };

  return {
    aura,
    tint() {
      const read = (springs: Spring[]) => oklabToHex(springs.map(({ value }) => value) as Oklab);
      const [ink, inkSoft, hairline, focusRing, shade, glow] = inks.map(read);
      return { surface: read(surface), ink, inkSoft, hairline, focusRing, shade, glow };
    },
    aim(next) {
      const goal = prepareAura(next);
      goal.surface.forEach((value, i) => (surface[i].goal = value));
      MOTION.forEach((name, i) => (motion[i].goal = goal.motion[name]));
      radiance.goal = goal.radiance;
      TINTS.forEach((name, i) => hexToOklab(next[name]).forEach((value, k) => (inks[i][k].goal = value)));
      crossing = Math.abs(radiance.goal - radiance.value) > CROSSING.least ? { from: radiance.value, inks: inks.map((ink) => ink.map(({ value }) => value)) } : null;
      const kept = new Set<string>();
      for (const layer of goal.layers) {
        kept.add(layer.key);
        const pole = poles.find((candidate) => candidate.layer.key === layer.key);
        if (pole) {
          pole.leaving = false;
          pole.chroma.goal = Math.hypot(layer.color[1], layer.color[2]);
          layer.color.forEach((value, i) => (pole.color[i].goal = value));
          SHAPE.forEach((name, i) => (pole.shape[i].goal = layer[name]));
          continue;
        }
        const fresh = poleOf(layer);
        fresh.shape[SHAPE.indexOf("strength")].value = 0;
        fresh.shape[SHAPE.indexOf("radius")].value = layer.radius * 0.35;
        poles.push(fresh);
      }
      for (const pole of poles) {
        if (kept.has(pole.layer.key)) continue;
        pole.leaving = true;
        pole.shape[SHAPE.indexOf("strength")].goal = 0;
        pole.shape[SHAPE.indexOf("radius")].goal = pole.layer.radius * 0.7;
      }
      moving = true;
      write();
    },
    step(seconds, time) {
      if (!moving) return false;
      moving = steer(time, () => {
        let active = false;
        const tints = (crossing ? inks.slice(TEXT_TINTS) : inks).flat();
        for (const item of [...surface, radiance, ...tints, ...motion]) active = advance(item, seconds) || active;
        for (const { color, chroma, shape } of poles) for (const item of [...color, chroma, ...shape]) active = advance(item, seconds) || active;
        cross();
        return active || crossing !== null;
      });
      poles = poles.filter(({ leaving, shape }) => !leaving || shape[SHAPE.indexOf("strength")].value > 0.004);
      write();
      return moving;
    },
    settle(time) {
      crossing = null;
      steer(time, () => {
        for (const item of [...surface, radiance, ...inks.flat(), ...motion, ...poles.flatMap(({ color, chroma, shape }) => [...color, chroma, ...shape])]) {
          item.value = item.goal;
          item.speed = 0;
        }
        return false;
      });
      poles = poles.filter((pole) => !pole.leaving);
      moving = false;
      write();
    },
  };
}
