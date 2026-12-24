import type { SoundProfile } from "./analysis";
import { colorDistance, contrastRatio, hexToHsl, hslToHex, mixHex, pushToContrast } from "./color";
import type { DnaSong } from "./dna";
import { SCRIABIN } from "./harmony";
import { hashString, seeded } from "./hash";
import type { Palette, Swatch } from "./palette";
import { MIN_TRUSTED_PULSE, chromaOf, essenceOf, fuseEssences, readSymbols, relate, type Essence, type Relation, type SymbolicReading } from "./symbols";

export type AuraKind = "track" | "ritual";
export type AuraSource = "audio" | "partial" | "seed";

export interface AuraTrackInput {
  song: DnaSong;
  duration: number;
  sound: SoundProfile | null;
  palette: Palette;
}

export interface AuraLayer {
  color: string;
  weight: number;
  depth: number;
  radius: number;
  x: number;
  y: number;
  phase: number;
  rhythm: number;
  track: number;
  origin: "cover" | "derived";
}

export interface AuraFrame {
  rms: number;
  bass: number;
  mid: number;
  treble: number;
  flux: number;
}

export interface AuraMotion {
  breathRate: number;
  driftSpeed: number;
  turbulence: number;
  glow: number;
  grain: number;
}

export interface AuraTokens {
  surface: string;
  ink: string;
  mutedInk: string;
  control: string;
  scrim: number;
}

export interface AuraField extends AuraTokens {
  layers: AuraLayer[];
  motion: AuraMotion;
  frames: AuraFrame[];
  frameRate: number;
}

export interface AuraTrack {
  song: DnaSong;
  duration: number;
  source: "audio" | "seed";
  frames: AuraFrame[];
  frameRate: number;
}

export interface Aura {
  kind: AuraKind;
  id: string;
  duration: number;
  source: AuraSource;
  audioCoverage: number;
  tracks: AuraTrack[];
  field: AuraField;
  symbols: SymbolicReading;
  relation: Relation | null;
}

export type RitualIds = [string, string, string];

export const RITUAL_SIZE = 3;
const RITUAL_SEPARATOR = "-";
const SONG_ID = /^[1-9]\d{0,14}$/;

const TRACK_LAYERS = 4;
const MAX_LAYERS = 5;
const NEUTRAL_CHROMA = 0.09;
const MIN_LAYER_DISTANCE = 14;
const TEXT_CONTRAST = 4.5;
const CONTROL_CONTRAST = 3;
const CALM_BREATH = 0.08;
const BEATS_PER_BREATH = 8;
const DEFAULT_FRAME_RATE = 20;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const round = (value: number, digits = 3) => Math.round(value * 10 ** digits) / 10 ** digits;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function encodeRitualIds(ids: readonly string[]): string | null {
  if (ids.length !== RITUAL_SIZE || !ids.every((id) => SONG_ID.test(id)) || new Set(ids).size !== RITUAL_SIZE) return null;
  return ids.join(RITUAL_SEPARATOR);
}

export function parseRitualIds(value: string | null | undefined): RitualIds | null {
  if (!value) return null;
  const ids = value.split(RITUAL_SEPARATOR);
  return encodeRitualIds(ids) === null ? null : (ids as RitualIds);
}

interface Tone {
  color: string;
  weight: number;
  origin: "cover" | "derived";
  track: number;
}

function awaken(hex: string, hue: number): string {
  const { h, s, l } = hexToHsl(hex);
  const neutral = chromaOf(hex) < NEUTRAL_CHROMA;
  return hslToHex({ h: neutral ? hue : h, s: neutral ? 0.42 : clamp(s * 1.1, 0.45, 0.92), l: clamp(l, 0.36, 0.7) });
}

function anchorHue(palette: Palette, essence: Essence): number {
  const vivid = palette.swatches
    .filter((swatch) => swatch.weight > 0 && chromaOf(swatch.hex) >= NEUTRAL_CHROMA)
    .sort((a, b) => Math.sqrt(b.weight) * chromaOf(b.hex) - Math.sqrt(a.weight) * chromaOf(a.hex))[0];
  if (vivid) return hexToHsl(vivid.hex).h;
  if (essence.key) return hexToHsl(SCRIABIN[essence.key.tonic]).h;
  return essence.seed % 360;
}

function isDistinct(color: string, tones: { color: string }[]): boolean {
  return tones.every((tone) => colorDistance(tone.color, color) >= MIN_LAYER_DISTANCE);
}

function tonesOf(palette: Palette, essence: Essence, track: number): Tone[] {
  const hue = anchorHue(palette, essence);
  const presence = ({ hex, weight }: Swatch) => Math.sqrt(weight) * (0.25 + chromaOf(hex));
  const tones: Tone[] = [];
  const candidates = palette.swatches.filter((swatch) => swatch.weight > 0).sort((a, b) => presence(b) - presence(a));
  for (const swatch of candidates) {
    if (tones.length >= MAX_LAYERS) break;
    const neutral = chromaOf(swatch.hex) < NEUTRAL_CHROMA;
    const color = awaken(swatch.hex, hue);
    if (isDistinct(color, tones)) tones.push({ color, weight: Math.sqrt(swatch.weight), origin: neutral ? "derived" : "cover", track });
  }

  const base = hexToHsl(tones[0]?.color ?? hslToHex({ h: hue, s: 0.5, l: 0.5 }));
  const lift = base.l > 0.55 ? -0.14 : 0.14;
  const relatives = [
    { h: base.h + 28, s: base.s, l: base.l + lift, weight: 0.45 },
    { h: base.h - 32, s: base.s * 0.95, l: base.l - lift * 0.6, weight: 0.4 },
    { h: base.h + 172, s: base.s * 0.75, l: base.l + lift * 0.5, weight: 0.22 },
    { h: base.h + 56, s: base.s * 0.9, l: base.l + lift * 1.3, weight: 0.3 },
    { h: base.h - 64, s: base.s * 0.85, l: base.l + lift, weight: 0.28 },
  ];
  for (const { h, s, l, weight } of relatives) {
    if (tones.length >= TRACK_LAYERS) break;
    const color = hslToHex({ h, s: clamp(s, 0.4, 0.9), l: clamp(l, 0.34, 0.74) });
    if (isDistinct(color, tones)) tones.push({ color, weight, origin: "derived", track });
  }
  return tones;
}

function fuseTones(groups: Tone[][]): Tone[] {
  const chosen: Tone[] = [];
  for (const group of groups) chosen.push(group.find((tone) => isDistinct(tone.color, chosen)) ?? group[0]);
  const rest = groups.flat().filter((tone) => !chosen.includes(tone));
  while (chosen.length < MAX_LAYERS && rest.length) {
    const reach = (tone: Tone) => Math.min(...chosen.map((other) => colorDistance(other.color, tone.color))) * (tone.origin === "cover" ? 1.3 : 1);
    const next = rest.reduce((best, tone) => (reach(tone) > reach(best) ? tone : best));
    rest.splice(rest.indexOf(next), 1);
    if (isDistinct(next.color, chosen)) chosen.push(next);
  }
  return chosen.map((tone) => {
    const siblings = chosen.filter((other) => other.track === tone.track);
    const total = siblings.reduce((sum, other) => sum + other.weight, 0);
    return { ...tone, weight: tone.weight / total / groups.length };
  });
}

function placeLayers(tones: Tone[], seed: number, motion: AuraMotion): AuraLayer[] {
  const random = seeded(hashString(`field:${seed}`));
  const turn = random() * Math.PI * 2;
  const total = tones.reduce((sum, tone) => sum + tone.weight, 0);
  const heaviest = Math.max(...tones.map((tone) => tone.weight));
  return tones.map((tone, i) => {
    const angle = turn + i * GOLDEN_ANGLE;
    const reach = 0.1 + 0.26 * Math.sqrt(i / Math.max(1, tones.length - 1));
    const presence = tone.weight / heaviest;
    return {
      color: tone.color,
      weight: tone.weight / total,
      depth: round(1 - presence),
      radius: round(0.32 + 0.3 * Math.sqrt(presence)),
      x: round(clamp(0.5 + Math.cos(angle) * reach + (random() - 0.5) * 0.08)),
      y: round(clamp(0.5 + Math.sin(angle) * reach + (random() - 0.5) * 0.08)),
      phase: round(random()),
      rhythm: round((0.7 + random() * 0.6) * (0.6 + motion.driftSpeed * 0.8)),
      track: tone.track,
      origin: tone.origin,
    };
  });
}

function tokensOf(layers: AuraLayer[], lightness: number): AuraTokens {
  const lead = layers.reduce((best, layer) => (layer.weight > best.weight ? layer : best));
  const { h, s } = hexToHsl(lead.color);
  const light = lightness > 0.62;
  const surface = hslToHex(light ? { h, s: Math.min(0.45, s), l: 0.92 } : { h, s: Math.min(0.5, s), l: 0.07 });
  const ink = pushToContrast(hslToHex(light ? { h, s: 0.4, l: 0.12 } : { h, s: 0.5, l: 0.94 }), surface, 12);
  const mutedInk = pushToContrast(mixHex(ink, surface, 0.18), surface, 7.5);
  const control = pushToContrast(lead.color, surface, CONTROL_CONTRAST);
  const readable = (scrim: number) => layers.every(({ color }) => isReadable(color, { surface, ink, mutedInk, control, scrim }));
  let scrim = 0;
  while (scrim < 1 && !readable(scrim)) scrim = round(scrim + 0.02, 2);
  return { surface, ink, mutedInk, control, scrim };
}

export interface CoverSource {
  id: string;
  palette: Palette;
}

function isReadable(color: string, { surface, ink, mutedInk, scrim }: AuraTokens): boolean {
  const backdrop = mixHex(color, surface, scrim);
  return contrastRatio(ink, backdrop) >= TEXT_CONTRAST && contrastRatio(mutedInk, backdrop) >= TEXT_CONTRAST;
}

export function settleLayers(layers: AuraLayer[], tokens: AuraTokens): AuraLayer[] {
  return layers.map((layer) => {
    let color = layer.color;
    for (let step = 1; step <= 25 && !isReadable(color, tokens); step++) color = mixHex(layer.color, tokens.surface, step / 25);
    return { ...layer, color };
  });
}

export function buildCoverField(covers: CoverSource[], tokens: AuraTokens, motion: AuraMotion): AuraField {
  const groups = covers.map(({ id, palette }, i) => tonesOf(palette, essenceOf(null, palette, 1, hashString(`aura:${id}`)), i));
  const seed = hashString(`cover:${covers.map((cover) => cover.id).join(RITUAL_SEPARATOR)}`);
  return { ...tokens, layers: settleLayers(placeLayers(fuseTones(groups), seed, motion), tokens), motion, frames: [], frameRate: DEFAULT_FRAME_RATE };
}

function motionOf({ heard, axes, pulse, pulseConfidence }: Essence): AuraMotion {
  const trusted = pulse > 0 && pulseConfidence >= MIN_TRUSTED_PULSE;
  if (!heard) return { breathRate: CALM_BREATH, driftSpeed: 0.2, turbulence: 0.15, glow: 0.5, grain: 0.2 };
  const unit = (value: number) => (value + 1) / 2;
  return {
    breathRate: round(trusted ? mix(CALM_BREATH, pulse / 60 / BEATS_PER_BREATH, clamp(pulseConfidence)) : CALM_BREATH, 4),
    driftSpeed: round(0.12 + 0.68 * unit(axes.motion) * (trusted ? 1 : 0.6) + 0.1 * unit(axes.air)),
    turbulence: round(0.08 + 0.42 * unit(axes.grain) + 0.3 * unit(axes.swing) + 0.15 * unit(axes.motion)),
    glow: round(0.3 + 0.4 * unit(axes.light) + 0.25 * unit(axes.air)),
    grain: round(0.05 + 0.65 * unit(axes.grain)),
  };
}

function framesOf(sound: SoundProfile | null): AuraFrame[] {
  return (sound?.frames ?? []).map(({ rms, bass, mid, treble, flux }) => ({ rms: round(rms), bass: round(bass), mid: round(mid), treble: round(treble), flux: round(flux) }));
}

function trackOf({ song, duration, sound }: AuraTrackInput): AuraTrack {
  const frames = framesOf(sound);
  return {
    song: { id: song.id, title: song.title, artist: song.artist },
    duration: Math.max(1, duration),
    source: frames.length ? "audio" : "seed",
    frames,
    frameRate: frames.length && sound ? sound.frameRate : DEFAULT_FRAME_RATE,
  };
}

function blendFrames(tracks: AuraTrack[]): { frames: AuraFrame[]; frameRate: number } {
  const heard = tracks.filter((track) => track.frames.length);
  if (!heard.length) return { frames: [], frameRate: DEFAULT_FRAME_RATE };
  const frameRate = heard[0].frameRate;
  const seconds = Math.min(...heard.map((track) => track.frames.length / track.frameRate));
  const frames = Array.from({ length: Math.max(1, Math.floor(seconds * frameRate)) }, (_, i) => {
    const moment = heard.map((track) => track.frames[Math.min(track.frames.length - 1, Math.floor((i / frameRate) * track.frameRate))]);
    const blend = (name: keyof AuraFrame) => round(moment.reduce((sum, frame) => sum + frame[name], 0) / moment.length);
    return { rms: blend("rms"), bass: blend("bass"), mid: blend("mid"), treble: blend("treble"), flux: blend("flux") };
  });
  return { frames, frameRate };
}

export function buildTrackAura(input: AuraTrackInput): Aura {
  const seed = hashString(`aura:${input.song.id}`);
  const track = trackOf(input);
  const essence = essenceOf(input.sound, input.palette, track.duration, seed);
  const motion = motionOf(essence);
  const layers = placeLayers(tonesOf(input.palette, essence, 0), seed, motion);
  return {
    kind: "track",
    id: input.song.id,
    duration: track.duration,
    source: track.source,
    audioCoverage: track.source === "audio" ? 1 : 0,
    tracks: [track],
    field: { layers, motion, ...tokensOf(layers, essence.cover.lightness), frames: track.frames, frameRate: track.frameRate },
    symbols: readSymbols(essence),
    relation: null,
  };
}

export function buildRitualAura(inputs: readonly [AuraTrackInput, AuraTrackInput, AuraTrackInput]): Aura {
  const id = encodeRitualIds(inputs.map((input) => input.song.id));
  if (id === null) throw new RangeError("O ritual precisa de três músicas diferentes");
  const seed = hashString(`ritual:${id}`);
  const tracks = inputs.map(trackOf);
  const essences = inputs.map((input, i) => essenceOf(input.sound, input.palette, tracks[i].duration, hashString(`aura:${input.song.id}`)));
  const essence = fuseEssences(essences, seed);
  const relation = relate(essences);
  const motion = motionOf(essence);
  const layers = placeLayers(fuseTones(inputs.map((input, i) => tonesOf(input.palette, essences[i], i))), seed, motion);
  const heard = tracks.filter((track) => track.source === "audio").length;
  return {
    kind: "ritual",
    id,
    duration: tracks.reduce((sum, track) => sum + track.duration, 0),
    source: heard === RITUAL_SIZE ? "audio" : heard ? "partial" : "seed",
    audioCoverage: heard / RITUAL_SIZE,
    tracks,
    field: { layers, motion, ...tokensOf(layers, essence.cover.lightness), ...blendFrames(tracks) },
    symbols: readSymbols(essence, relation),
    relation,
  };
}
