import type { SoundProfile } from "./analysis";
import { hexToHsl } from "./color";
import { FIFTHS, type Key } from "./harmony";
import { hashString, seeded } from "./hash";
import { ARCS, COLORS, echoes, EPITHETS, GESTURES, LIGHTS, MESSAGES, MODES, NOUNS, overlaps, SHADES, TEXTURES, TRIO_HUES, TRIOS, VOICES, type Family, type Gesture, type Temperature, type Voice } from "./lexicon";
import type { Palette, Swatch } from "./palette";

export const ANGEL_NUMBERS = ["111", "222", "333", "444", "555", "666", "777", "888", "999", "1010", "1111", "1212"] as const;
export type AngelNumber = (typeof ANGEL_NUMBERS)[number];

export const MIN_TRUSTED_PULSE = 0.25;
const LEVEL_EDGE = 0.35;

const AXES = ["weight", "body", "air", "light", "grain", "swing", "motion"] as const;
export const AXES_COMPARED = ["light", "motion", "weight", "grain"] as const;
export type Axis = (typeof AXES)[number];
export type Axes = Record<Axis, number>;

const REFERENCE = {
  bass: { center: 0.79, spread: 0.12 },
  mid: { center: 0.76, spread: 0.1 },
  treble: { center: 0.49, spread: 0.18 },
  brightness: { center: 0.9, spread: 0.065 },
  texture: { center: 0.72, spread: 0.32 },
  dynamics: { center: 0.33, spread: 0.2 },
  density: { center: 0.58, spread: 0.32 },
  pulse: { center: 100, spread: 36 },
  duration: { center: 255, spread: 120 },
};

export interface CoverTone {
  warmth: number;
  lightness: number;
  chroma: number;
}

export interface Essence {
  heard: boolean;
  axes: Axes;
  key: Key | null;
  pulse: number;
  pulseConfidence: number;
  cover: CoverTone;
  duration: number;
  seed: number;
}

export type RelationKind = "convergence" | "passage" | "contrast";

export interface Relation {
  kind: RelationKind;
  affinity: number;
  arc: { axis: "light" | "motion" | "weight"; direction: "up" | "down" } | null;
  unheard: number;
}

export interface SymbolicReading {
  number: AngelNumber;
  archetype: string;
  reading: string;
}

type Level = "low" | "mid" | "high";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const centered = (value: number, { center, spread }: { center: number; spread: number }) => clamp((value - center) / spread, -1, 1);
const levelOf = (value: number): Level => (value < -LEVEL_EDGE ? "low" : value > LEVEL_EDGE ? "high" : "mid");
const average = (values: number[]) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0);

const STILL: Axes = { weight: 0, body: 0, air: 0, light: 0, grain: 0, swing: 0, motion: 0 };

export function chromaOf(hex: string): number {
  const { s, l } = hexToHsl(hex);
  return s * (1 - Math.abs(2 * l - 1));
}

export function coverTone(swatches: Swatch[]): CoverTone {
  const tone: CoverTone = { warmth: 0, lightness: 0, chroma: 0 };
  let hueWeight = 0;
  for (const { hex, weight } of swatches) {
    const { h, l } = hexToHsl(hex);
    const chroma = chromaOf(hex);
    tone.lightness += weight * l;
    tone.chroma += weight * chroma;
    tone.warmth += weight * chroma * Math.cos(((h - 35) * Math.PI) / 180);
    hueWeight += weight * chroma;
  }
  tone.warmth = hueWeight > 0.02 ? tone.warmth / hueWeight : 0;
  return tone;
}

export function essenceOf(sound: SoundProfile | null, palette: Palette, duration: number, seed: number): Essence {
  const cover = coverTone(palette.swatches);
  const base = { cover, duration: Math.max(1, duration), seed };
  if (!sound?.frames.length) return { ...base, heard: false, axes: { ...STILL }, key: null, pulse: 0, pulseConfidence: 0 };

  const trust = sound.pulse > 0 && sound.pulseConfidence >= MIN_TRUSTED_PULSE ? sound.pulseConfidence : 0;
  const density = centered(sound.density, REFERENCE.density);
  const tempo = centered(sound.pulse, REFERENCE.pulse);
  return {
    ...base,
    heard: true,
    key: sound.key,
    pulse: trust ? sound.pulse : 0,
    pulseConfidence: sound.pulseConfidence,
    axes: {
      weight: centered(sound.bands.bass, REFERENCE.bass),
      body: centered(sound.bands.mid, REFERENCE.mid),
      air: centered(sound.bands.treble, REFERENCE.treble),
      light: centered(sound.brightness, REFERENCE.brightness),
      grain: centered(sound.texture, REFERENCE.texture),
      swing: centered(sound.dynamics, REFERENCE.dynamics),
      motion: density * (1 - 0.5 * trust) + tempo * 0.5 * trust,
    },
  };
}

function nearestOctave(pulse: number, target: number): number {
  return [pulse / 2, pulse, pulse * 2].reduce((best, value) => (Math.abs(Math.log2(value / target)) < Math.abs(Math.log2(best / target)) ? value : best), pulse);
}

export function fuseEssences(essences: Essence[], seed: number): Essence {
  const heard = essences.filter((e) => e.heard);
  const axes = { ...STILL };
  for (const axis of AXES) axes[axis] = average(heard.map((e) => e.axes[axis]));

  const keys = heard.flatMap((e) => (e.key ? [e.key] : []));
  const strongest = keys.reduce<Key | null>((best, key) => (!best || key.confidence > best.confidence ? key : best), null);
  const lean = keys.reduce((sum, key) => sum + (key.mode === "maior" ? key.confidence : -key.confidence), 0);
  const key = strongest && {
    tonic: strongest.tonic,
    mode: lean === 0 ? strongest.mode : lean > 0 ? ("maior" as const) : ("menor" as const),
    confidence: Math.min(1, Math.abs(lean) / Math.max(1, keys.length)),
  };

  const pulsing = heard.filter((e) => e.pulse > 0);
  const leader = pulsing.reduce<Essence | null>((best, e) => (!best || e.pulseConfidence > best.pulseConfidence ? e : best), null);
  const trust = pulsing.reduce((sum, e) => sum + e.pulseConfidence, 0);
  return {
    heard: heard.length > 0,
    axes,
    key,
    pulse: leader ? pulsing.reduce((sum, e) => sum + nearestOctave(e.pulse, leader.pulse) * e.pulseConfidence, 0) / trust : 0,
    pulseConfidence: heard.length ? trust / heard.length : 0,
    cover: {
      warmth: average(essences.map((e) => e.cover.warmth)),
      lightness: average(essences.map((e) => e.cover.lightness)),
      chroma: average(essences.map((e) => e.cover.chroma)),
    },
    duration: essences.reduce((sum, e) => sum + e.duration, 0),
    seed,
  };
}

export function harmonicDistance(a: Key, b: Key): number {
  const steps = Math.abs(FIFTHS.indexOf(a.tonic) - FIFTHS.indexOf(b.tonic));
  return (Math.min(steps, 12 - steps) / 6) * 0.7 + (a.mode === b.mode ? 0 : 0.3);
}

function distanceBetween(a: Essence, b: Essence): number {
  const color = (Math.abs(a.cover.warmth - b.cover.warmth) / 2 + Math.abs(a.cover.lightness - b.cover.lightness)) / 2;
  if (!a.heard || !b.heard) return color;
  const sonic = average(AXES.map((axis) => Math.abs(a.axes[axis] - b.axes[axis]) / 2));
  const harmonic = a.key && b.key ? harmonicDistance(a.key, b.key) : 0.5;
  return sonic * 0.6 + harmonic * 0.25 + color * 0.15;
}

export function relate(essences: Essence[]): Relation {
  const distances: number[] = [];
  for (let i = 0; i < essences.length; i++) for (let j = i + 1; j < essences.length; j++) distances.push(distanceBetween(essences[i], essences[j]));
  const affinity = clamp(1 - average(distances) * 2, 0, 1);
  const first = essences[0];
  const last = essences[essences.length - 1];
  let arc: Relation["arc"] = null;
  if (first?.heard && last?.heard) {
    const [axis, change] = (["light", "motion", "weight"] as const)
      .map((name) => [name, last.axes[name] - first.axes[name]] as const)
      .reduce((best, item) => (Math.abs(item[1]) > Math.abs(best[1]) ? item : best));
    if (Math.abs(change) >= 0.5) arc = { axis, direction: change > 0 ? "up" : "down" };
  }
  return {
    kind: affinity >= 0.42 ? "convergence" : affinity >= 0.25 ? "passage" : "contrast",
    affinity,
    arc,
    unheard: essences.filter((e) => !e.heard).length,
  };
}

type NumberProfile = Partial<Axes> & { mode?: number; span?: number };

const NUMBER_PROFILES: Record<AngelNumber, NumberProfile> = {
  "111": { light: 1, motion: 0.6, mode: 0.8, span: -0.3 },
  "222": { body: 1, grain: -0.7, swing: -0.4 },
  "333": { air: 0.7, swing: 1, mode: 0.6 },
  "444": { weight: 1, swing: -0.8, motion: -0.3 },
  "555": { motion: 1, grain: 0.7, swing: 0.4 },
  "666": { weight: 0.8, light: -0.7, grain: 0.6 },
  "777": { motion: -1, light: -0.5, mode: -0.5 },
  "888": { weight: 0.6, motion: 0.8, mode: 0.8 },
  "999": { swing: 0.7, mode: -1, body: -0.4, span: 0.4 },
  "1010": { air: 0.9, weight: -0.9, light: 0.4 },
  "1111": { air: 0.8, grain: 0.8, swing: -0.6 },
  "1212": { body: 0.7, motion: -0.4, mode: 0.8, span: 0.3 },
};
const AFFINITY = 0.7;
const NUMBER_CHANCE = 0.5;
const FAMILY_CHANCE = 0.44;

export function chanceOf(seed: number, name: string): number {
  const draw = clamp(seeded(hashString(`${seed}:${name}`))(), 1e-9, 1 - 1e-9);
  return -Math.log(-Math.log(draw));
}

export function angelNumberOf(essence: Essence, songs = 1): AngelNumber {
  const mode = essence.key ? (essence.key.mode === "maior" ? 1 : -1) * essence.key.confidence * 0.45 : 0;
  const tonic = essence.key ? FIFTHS.indexOf(essence.key.tonic) : -1;
  const span = centered(essence.duration / songs, REFERENCE.duration);
  let best: AngelNumber = ANGEL_NUMBERS[0];
  let bestScore = -Infinity;
  ANGEL_NUMBERS.forEach((number, position) => {
    const profile = NUMBER_PROFILES[number];
    let dot = (profile.mode ?? 0) * mode + (profile.span ?? 0) * span;
    let norm = (profile.mode ?? 0) ** 2 + (profile.span ?? 0) ** 2;
    for (const axis of AXES) {
      const pull = profile[axis] ?? 0;
      dot += pull * essence.axes[axis];
      norm += pull ** 2;
    }
    const resonance = tonic === position && essence.key ? 0.15 * essence.key.confidence : 0;
    const affinity = Math.tanh(dot / Math.sqrt(norm)) * AFFINITY;
    const score = affinity + resonance + chanceOf(essence.seed, number) * NUMBER_CHANCE;
    if (score > bestScore) {
      bestScore = score;
      best = number;
    }
  });
  return best;
}

export const TITLE_LIMIT = 26;
export const READING_LIMIT = { track: 114, synastry: 96, ritual: 97 };
const TITLE_WORDS = 4;
const MODE_TRUST = 0.35;

export interface Quill {
  draw(slot: string, options: readonly string[], rules?: { beside?: readonly string[]; room?: number }): string;
  title(nouns: readonly string[], epithets: readonly string[]): string;
}

const entryOf = (text: string) => text.split(" ", 2).join(" ");

export function quillOf(signature: string): Quill {
  const choose = (slot: string, options: readonly string[]) => options[Math.floor(seeded(hashString(`${signature}:${slot}`))() * options.length)];
  const narrow = (options: readonly string[], ...tests: ((option: string) => boolean)[]) =>
    tests.reduce((kept, test) => {
      const next = kept.filter(test);
      return next.length ? next : kept;
    }, options);
  return {
    draw: (slot, options, { beside = [], room = Infinity } = {}) =>
      choose(
        slot,
        narrow(
          options,
          (option) => option.length <= room,
          (option) => !beside.some((text) => echoes(text, option)),
          (option) => !beside.some((text) => entryOf(text) === entryOf(option)),
        ),
      ),
    title(nouns, epithets) {
      const noun = choose("noun", nouns);
      const fits = (epithet: string) => noun.length + epithet.length < TITLE_LIMIT && `${noun} ${epithet}`.split(" ").length <= TITLE_WORDS && !overlaps(noun, epithet);
      return `${noun} ${choose("epithet", narrow(epithets, fits))}`;
    },
  };
}

const temperatureOf = ({ warmth, chroma }: CoverTone): Temperature => (chroma < 0.08 || Math.abs(warmth) < 0.2 ? "neutral" : warmth > 0 ? "warm" : "cool");
const coverLevel = ({ lightness }: CoverTone): Level => (lightness < 0.33 ? "low" : lightness > 0.62 ? "high" : "mid");

function voiceOf({ weight, body, air }: Axes): Voice {
  const ranked: [Voice, number][] = [
    ["bass", weight],
    ["mid", body],
    ["treble", air],
  ];
  ranked.sort((a, b) => b[1] - a[1]);
  return ranked[0][1] - ranked[2][1] < LEVEL_EDGE ? "balance" : ranked[0][0];
}

function familyOf({ axes, heard, seed }: Essence): Family {
  const pulls: [Family, number][] = [
    ["weight", axes.weight],
    ["body", axes.body],
    ["air", axes.air],
    ["rough", axes.grain],
    ["soft", -axes.grain],
    ["swing", axes.swing],
  ];
  const scored = pulls.map(([family, pull]) => [family, (heard ? pull : 0) + chanceOf(seed, family) * FAMILY_CHANCE] as const);
  return scored.reduce((best, item) => (item[1] > best[1] ? item : best))[0];
}

function gestureOf({ axes, pulse }: Essence): Gesture {
  if (levelOf(axes.swing) === "high") return "wide";
  if (!pulse) return levelOf(axes.motion) === "high" ? "running" : "floating";
  const motion = levelOf(axes.motion);
  return motion === "high" ? "running" : motion === "low" ? "resting" : "walking";
}

export function readSymbols(essence: Essence, relation?: Relation): SymbolicReading {
  const { axes, cover, heard, key, seed } = essence;
  const number = angelNumberOf(essence, relation ? 3 : 1);
  const light = heard ? levelOf(axes.light) : coverLevel(cover);
  const pace = heard && axes.motion > 0 ? "fast" : "slow";
  const family = familyOf(essence);
  const voice = voiceOf(axes);
  const quill = quillOf(`symbols:${seed}:${family}:${voice}:${light}:${pace}`);
  const archetype = quill.title(NOUNS[family], EPITHETS[light][pace]);
  const messages = MESSAGES[number];

  if (relation) {
    const { kind, arc } = relation;
    const opening = quill.draw("opening", (heard ? TRIOS : TRIO_HUES)[kind], { beside: [archetype] });
    const course = arc && quill.draw("course", ARCS[arc.axis][arc.direction], { beside: [archetype, opening] });
    const led = course !== null && quill.draw("form", ["encontro", "percurso"]) === "percurso";
    const first = led ? course : opening;
    const second = course && !led ? course : quill.draw("message", messages, { beside: [archetype, first], room: READING_LIMIT.ritual - first.length - 1 });
    return { number, archetype, reading: `${first} ${second}` };
  }

  const scene = () => {
    const sound = quill.draw("voice", VOICES[voice], { beside: [archetype] });
    return `${sound}, ${quill.draw("light", LIGHTS[light], { beside: [archetype, sound] })}.`;
  };
  const sources: Record<string, () => string> = heard
    ? {
        cena: scene,
        paisagem: scene,
        gesto: () => quill.draw("gesture", GESTURES[gestureOf(essence)], { beside: [archetype] }),
        textura: () => quill.draw("texture", TEXTURES[levelOf(axes.grain)], { beside: [archetype] }),
        ...(key && key.confidence >= MODE_TRUST ? { harmonia: () => quill.draw("mode", MODES[key.mode], { beside: [archetype] }) } : {}),
      }
    : {
        cor: () => quill.draw("color", COLORS[temperatureOf(cover)], { beside: [archetype] }),
        tinta: () => quill.draw("tint", COLORS[temperatureOf(cover)], { beside: [archetype] }),
        claridade: () => quill.draw("shade", SHADES[coverLevel(cover)], { beside: [archetype] }),
      };
  const moment = sources[quill.draw("source", Object.keys(sources))]();
  const message = quill.draw("message", messages, { beside: [archetype, moment], room: READING_LIMIT.track - moment.length - 1 });
  return { number, archetype, reading: `${moment} ${message}` };
}
