import type { SoundProfile } from "./analysis";
import { harmonize, polarityOf, type ColorSource, type Polarity } from "./chroma";
import { colorDistance, hexToOklch, oklchToHex, relativeLuminance } from "./color";
import { SCRIABIN } from "./harmony";
import { hashString, seeded } from "./hash";
import { tintFor, type Tint } from "./ink";
import type { Palette, Swatch } from "./palette";
import type { SongTitle } from "./song";
import { readSynastry } from "./synastry";
import { MIN_TRUSTED_PULSE, chromaOf, essenceOf, fuseEssences, readSymbols, relate, type Essence, type Relation, type SymbolicReading } from "./symbols";

export type AuraKind = "track" | "synastry" | "ritual";
export type AuraSource = "audio" | "partial" | "seed";

export interface AuraTrackInput {
  song: SongTitle;
  duration: number;
  sound: SoundProfile | null;
  palette: Palette;
}

export type AuraRole = "core" | "halo" | "veil";

export interface AuraLayer {
  key: string;
  role: AuraRole;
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

export interface AuraTokens extends Tint {
  polarity: Polarity;
  surface: string;
}

export interface AuraField extends AuraTokens {
  layers: AuraLayer[];
  motion: AuraMotion;
  frames: AuraFrame[];
  frameRate: number;
}

export interface AuraTrack {
  song: SongTitle;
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

export type SynastryIds = [string, string];
export type RitualIds = [string, string, string];

export const SYNASTRY_SIZE = 2;
export const RITUAL_SIZE = 3;
const ID_SEPARATOR = "-";
const SONG_ID = /^[1-9]\d{0,14}$/;

const COLORS_PER_AURA = 3;
const NEUTRAL_CHROMA = 0.09;
const MIN_COLOR_DISTANCE = 12;
const ECHO_WEIGHT = 0.45;
const CALM_BREATH = 0.08;
const BEATS_PER_BREATH = 8;
const DEFAULT_FRAME_RATE = 20;
const STAGING: Record<AuraRole, { reach: number; radius: number; lift: number }> = {
  core: { reach: 0.03, radius: 0.4, lift: 0.08 },
  halo: { reach: 0.13, radius: 0.62, lift: 0.05 },
  veil: { reach: 0.4, radius: 0.6, lift: 0 },
};
const MEETING = { core: { reach: 0.17, radius: 0.42, y: 0.4 }, halo: { reach: 0.21, radius: 0.5, y: 0.46 } };
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const round = (value: number, digits = 3) => Math.round(value * 10 ** digits) / 10 ** digits;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function encodeIds(ids: readonly string[], size: number): string | null {
  if (ids.length !== size || !ids.every((id) => SONG_ID.test(id)) || new Set(ids).size !== size) return null;
  return ids.join(ID_SEPARATOR);
}

function parseIds(value: string | null | undefined, size: number): string[] | null {
  if (!value) return null;
  const ids = value.split(ID_SEPARATOR);
  return encodeIds(ids, size) === null ? null : ids;
}

export const encodeRitualIds = (ids: readonly string[]) => encodeIds(ids, RITUAL_SIZE);
export const parseRitualIds = (value: string | null | undefined) => parseIds(value, RITUAL_SIZE) as RitualIds | null;
export const encodeSynastryIds = (ids: readonly string[]) => encodeIds(ids, SYNASTRY_SIZE);
export const parseSynastryIds = (value: string | null | undefined) => parseIds(value, SYNASTRY_SIZE) as SynastryIds | null;

interface Tone extends ColorSource {
  origin: "cover" | "derived";
  track: number;
}

function anchorHue(palette: Palette, essence: Essence): number {
  const vivid = palette.swatches
    .filter((swatch) => swatch.weight > 0 && chromaOf(swatch.hex) >= NEUTRAL_CHROMA)
    .sort((a, b) => Math.sqrt(b.weight) * chromaOf(b.hex) - Math.sqrt(a.weight) * chromaOf(a.hex))[0];
  if (vivid) return hexToOklch(vivid.hex).h;
  if (essence.key) return hexToOklch(SCRIABIN[essence.key.tonic]).h;
  return essence.seed % 360;
}

function isDistinct(hex: string, tones: ColorSource[]): boolean {
  return tones.every((tone) => colorDistance(tone.hex, hex) >= MIN_COLOR_DISTANCE);
}

function tonesOf(palette: Palette, essence: Essence, track: number): Tone[] {
  const hue = anchorHue(palette, essence);
  const presence = ({ hex, weight }: Swatch) => Math.sqrt(weight) * (0.25 + chromaOf(hex));
  const tones: Tone[] = [];
  const candidates = palette.swatches.filter((swatch) => swatch.weight > 0).sort((a, b) => presence(b) - presence(a));
  for (const swatch of candidates) {
    if (tones.length >= COLORS_PER_AURA) break;
    const neutral = chromaOf(swatch.hex) < NEUTRAL_CHROMA;
    const hex = neutral ? oklchToHex({ l: hexToOklch(swatch.hex).l, c: 0.02, h: hue }) : swatch.hex;
    if (isDistinct(hex, tones)) tones.push({ hex, weight: Math.sqrt(swatch.weight), origin: neutral ? "derived" : "cover", track });
  }
  const lead = hexToOklch(tones[0]?.hex ?? oklchToHex({ l: 0.5, c: 0.02, h: hue }));
  for (let step = 1; tones.length < COLORS_PER_AURA; step++) {
    const lift = (step % 2 ? 0.14 : -0.14) * Math.ceil(step / 2);
    tones.push({ hex: oklchToHex({ l: clamp(lead.l + lift, 0.08, 0.95), c: lead.c, h: lead.h }), weight: 0.4 / step, origin: "derived", track });
  }
  return tones;
}

function leadsOf(groups: Tone[][]): Tone[] {
  const chosen: Tone[] = [];
  for (const group of groups) chosen.push(group.find((tone) => tone.origin === "cover" && isDistinct(tone.hex, chosen)) ?? group[0]);
  for (const tone of groups.flat()) {
    if (chosen.length >= COLORS_PER_AURA) break;
    if (!chosen.includes(tone)) chosen.push(tone);
  }
  return chosen;
}

export interface AuraLight {
  color: string;
  weight: number;
  track: number;
  origin: "cover" | "derived";
}

function blendLights(tones: Tone[], palettes: readonly Palette[]): { lights: AuraLight[]; tokens: AuraTokens } {
  const polarity = polarityOf(palettes.flatMap(({ swatches }) => swatches.map(({ hex, weight }) => ({ hex, weight }))));
  const { surface, colors } = harmonize(tones, polarity);
  const lights = tones.map(({ weight, track, origin }, i) => ({ color: colors[i], weight, track, origin }));
  return { lights, tokens: { polarity, surface, ...tintFor([...colors, surface]) } };
}

export function rolesOf(colors: readonly string[]): AuraRole[] {
  const order = [...colors.keys()].sort((a, b) => relativeLuminance(colors[b]) - relativeLuminance(colors[a]) || a - b);
  return colors.map((_, i) => (["core", "halo"] as const)[order.indexOf(i)] ?? "veil");
}

export function pairRolesOf(lights: readonly AuraLight[]): AuraRole[] {
  const order = [...lights.keys()].sort((a, b) => relativeLuminance(lights[b].color) - relativeLuminance(lights[a].color) || a - b);
  const [core] = order;
  const halo = order.find((i) => lights[i].track !== lights[core].track) ?? order[1];
  return lights.map((_, i) => (i === core ? "core" : i === halo ? "halo" : "veil"));
}

function meet(layers: AuraLayer[], roles: AuraRole[]): AuraLayer[] {
  const core = layers[roles.indexOf("core")];
  const side = core.track === 0 ? -1 : 1;
  return layers.map((layer, i) => {
    const role = roles[i];
    if (role === "veil") return { ...layer, role, radius: STAGING.veil.radius };
    const { reach, radius, y } = MEETING[role];
    return { ...layer, role, radius, x: round(0.5 + side * (role === "core" ? reach : -reach) + (layer.x - 0.5) * 0.1), y: round(y + (layer.y - 0.5) * 0.1) };
  });
}

function placeLayers(tones: AuraLight[], seed: number, motion: AuraMotion): AuraLayer[] {
  const random = seeded(hashString(`field:${seed}`));
  const turn = random() * Math.PI * 2;
  const total = tones.reduce((sum, tone) => sum + tone.weight, 0);
  const heaviest = Math.max(...tones.map((tone) => tone.weight));
  const roles = rolesOf(tones.map((tone) => tone.color));
  return tones.map((tone, i) => {
    const role = roles[i];
    const { reach, radius, lift } = STAGING[role];
    const angle = turn + i * GOLDEN_ANGLE;
    const presence = tone.weight / heaviest;
    return {
      key: `luz:${i}`,
      role,
      color: tone.color,
      weight: tone.weight / total,
      depth: round(1 - presence),
      radius: round(radius * (0.9 + 0.1 * Math.sqrt(presence))),
      x: round(clamp(0.5 + Math.cos(angle) * reach + (random() - 0.5) * 0.04)),
      y: round(clamp(0.5 - lift + Math.sin(angle) * reach + (random() - 0.5) * 0.04)),
      phase: round(random()),
      rhythm: round((0.7 + random() * 0.6) * (0.6 + motion.driftSpeed * 0.8)),
      track: tone.track,
      origin: tone.origin,
    };
  });
}

export function echoOf(lights: readonly AuraLight[]): AuraLight {
  const roles = rolesOf(lights.map((light) => light.color));
  const source = lights[Math.max(0, roles.indexOf("veil"))];
  return { ...source, weight: source.weight * ECHO_WEIGHT, origin: "derived" };
}

export interface CoverSource {
  id: string;
  palette: Palette;
}

export function coverLights(covers: readonly CoverSource[]): { lights: AuraLight[]; tokens: AuraTokens } {
  const groups = covers.map(({ id, palette }, i) => tonesOf(palette, essenceOf(null, palette, 1, hashString(`aura:${id}`)), i));
  return blendLights(
    covers.length === RITUAL_SIZE ? leadsOf(groups).map((tone) => ({ ...tone, weight: 1 })) : leadsOf(groups),
    covers.map(({ palette }) => palette),
  );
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
  const { lights, tokens } = blendLights(tonesOf(input.palette, essence, 0), [input.palette]);
  const layers = placeLayers([...lights, echoOf(lights)], seed, motion);
  return {
    kind: "track",
    id: input.song.id,
    duration: track.duration,
    source: track.source,
    audioCoverage: track.source === "audio" ? 1 : 0,
    tracks: [track],
    field: { layers, motion, ...tokens, frames: track.frames, frameRate: track.frameRate },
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
  const { lights, tokens } = blendLights(
    leadsOf(inputs.map((input, i) => tonesOf(input.palette, essences[i], i))).map((tone) => ({ ...tone, weight: 1 })),
    inputs.map((input) => input.palette),
  );
  const layers = placeLayers(lights, seed, motion);
  const heard = tracks.filter((track) => track.source === "audio").length;
  return {
    kind: "ritual",
    id,
    duration: tracks.reduce((sum, track) => sum + track.duration, 0),
    source: heard === RITUAL_SIZE ? "audio" : heard ? "partial" : "seed",
    audioCoverage: heard / RITUAL_SIZE,
    tracks,
    field: { layers, motion, ...tokens, ...blendFrames(tracks) },
    symbols: readSymbols(essence, relation),
    relation,
  };
}

export function buildSynastryAura(inputs: readonly [AuraTrackInput, AuraTrackInput]): Aura {
  const id = encodeSynastryIds(inputs.map((input) => input.song.id));
  if (id === null) throw new RangeError("A sinastria precisa de duas músicas diferentes");
  const seed = hashString(`sinastria:${id}`);
  const tracks = inputs.map(trackOf);
  const [first, second] = inputs.map((input, i) => essenceOf(input.sound, input.palette, tracks[i].duration, hashString(`aura:${input.song.id}`)));
  const essence = fuseEssences([first, second], seed);
  const relation = relate([first, second]);
  const motion = motionOf(essence);
  const { lights, tokens } = blendLights(
    leadsOf(inputs.map((input, i) => tonesOf(input.palette, i ? second : first, i))),
    inputs.map((input) => input.palette),
  );
  const heard = tracks.filter((track) => track.source === "audio").length;
  return {
    kind: "synastry",
    id,
    duration: tracks.reduce((sum, track) => sum + track.duration, 0),
    source: heard === SYNASTRY_SIZE ? "audio" : heard ? "partial" : "seed",
    audioCoverage: heard / SYNASTRY_SIZE,
    tracks,
    field: { layers: meet(placeLayers(lights, seed, motion), pairRolesOf(lights)), motion, ...tokens, ...blendFrames(tracks) },
    symbols: readSynastry([first, second], essence, relation),
    relation,
  };
}
