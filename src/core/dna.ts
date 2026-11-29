/**
 * O DNA da música: transforma som, forma e capa num desenho determinístico.
 *
 * Leitura do desenho:
 * - do centro para fora é o tempo, do primeiro ao último segundo;
 * - a volta de cada anel é a harmonia, no ciclo de quintas;
 * - a espessura é a intensidade; o tremor é a textura e a dinâmica;
 * - as cores vêm do tom (Scriabin), de cada trecho e da capa.
 */

import { contrastRatio, hexToHsl, hslToHex, inkFor, mixHex, pushToContrast, relativeLuminance } from "./color";
import { FIFTHS, SCRIABIN, keyName } from "./harmony";
import type { SoundProfile } from "./analysis";
import { sectionAt, type Section, type SectionKind } from "./lyrics";
import { hashString } from "./hash";
import type { CodeKind } from "./code";

export interface DnaSong {
  id: string;
  title: string;
  artist: string;
}

export interface DnaInput {
  song: DnaSong;
  kind?: CodeKind;
  duration: number; // segundos
  sound: SoundProfile | null;
  sections: Section[];
  hasLyrics: boolean;
  palette: { dominant: string; colors: string[] };
}

export interface Ring {
  time: number;
  radius: number; // 0..1
  width: number; // 0..1, em unidades de raio
  color: string;
  profile: number[]; // 12 valores, 0..1, no ciclo de quintas
  wobble: number; // 0..1
  harmonics: [number, number, number, number]; // frequências e fases do tremor
  section: SectionKind;
  boundary: boolean;
  glow: boolean;
}

export interface Reading {
  label: string;
  value: string;
}

export interface Dna {
  song: DnaSong;
  /** Música ou álbum: vai para o código do anel externo e para o link. */
  kind: CodeKind;
  /** Nome de cada trecho no tempo (no álbum, as faixas). */
  marks?: { start: number; end: number; label: string }[];
  duration: number;
  rings: Ring[];
  sections: Section[];
  background: string;
  ink: string;
  core: string;
  rotation: number;
  readings: Reading[];
}

export const CORE_RADIUS = 0.13;
/** Anel do código, fora do desenho (em unidades do raio do DNA). */
export const CODE_RADIUS = 1.075;
export const CODE_WIDTH = 0.026;
/** Raio total ocupado, contando o anel do código. */
export const OUTER_RADIUS = CODE_RADIUS + CODE_WIDTH;

/**
 * Fundo e cor do texto de uma música, só a partir da capa.
 * Fica pronto antes da análise, para a tela já mudar de clima na transição.
 */
export function atmosphere(palette: { dominant: string; colors: string[] }): { background: string; ink: string } {
  const hsl = hexToHsl(palette.dominant);
  // Tira o cinza morto de capas muito lavadas e evita brancos e pretos puros.
  const background = hslToHex({ h: hsl.h, s: Math.min(0.85, hsl.s * 1.1), l: Math.max(0.07, Math.min(0.88, hsl.l)) });
  return { background, ink: inkFor(background, palette.colors) };
}

const SECTION_ENERGY: Record<SectionKind, number> = {
  intro: 0.72,
  verso: 0.92,
  "refrão": 1.18,
  ponte: 1.02,
  instrumental: 0.88,
  final: 0.7,
};

/** Gerador pseudoaleatório com semente (mulberry32), para o desenho ser sempre igual. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface WindowFeatures {
  rms: number;
  brightness: number;
  texture: number;
  flux: number;
  chroma: number[];
}

/** Média dos quadros da prévia que representam um anel (posição 0..1 dentro da faixa). */
export function windowOf(frames: SoundProfile["frames"], position: number, count: number, random: () => number): WindowFeatures {
  const out: WindowFeatures = { rms: 0.5, brightness: 0.5, texture: 0.15, flux: 0.3, chroma: new Array(12).fill(1 / 12) };
  if (!frames.length) {
    out.chroma = out.chroma.map(() => 0.4 + random() * 0.6);
    return out;
  }
  const center = position * (frames.length - 1);
  const half = Math.max(2, frames.length / count);
  const from = Math.max(0, Math.floor(center - half));
  const to = Math.min(frames.length - 1, Math.ceil(center + half));
  const n = to - from + 1;
  out.chroma.fill(0);
  out.rms = out.brightness = out.texture = out.flux = 0;
  for (let f = from; f <= to; f++) {
    const fr = frames[f];
    out.rms += fr.rms / n;
    out.brightness += fr.brightness / n;
    out.texture += fr.texture / n;
    out.flux += fr.flux / n;
    for (let k = 0; k < 12; k++) out.chroma[k] += fr.chroma[k] / n;
  }
  return out;
}

/** Cor de um anel: base da paleta, puxada para o tom e para a nota mais forte. */
export function ringColor(base: string, keyColor: string, chroma: number[], brightness: number, background: string, minContrast: number): string {
  const dominantPc = chroma.indexOf(Math.max(...chroma));
  let color = mixHex(mixHex(base, keyColor, 0.3), SCRIABIN[dominantPc], 0.15);
  const hsl = hexToHsl(color);
  color = hslToHex({ ...hsl, s: Math.min(1, hsl.s * 1.2 + 0.05), l: Math.max(0.1, Math.min(0.9, hsl.l + (brightness - 0.5) * 0.2)) });
  return contrastRatio(color, background) < minContrast ? pushToContrast(color, background, minContrast) : color;
}

export function profileOf(chroma: number[]): number[] {
  const ordered = FIFTHS.map((pc) => chroma[pc]);
  const max = Math.max(...ordered) || 1;
  return ordered.map((v) => round(Math.pow(v / max, 1.5)));
}

export const round = (v: number, digits = 3) => Math.round(v * 10 ** digits) / 10 ** digits;

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function describeLight(brightness: number): string {
  if (brightness < 0.42) return "sombria";
  if (brightness < 0.52) return "penumbra";
  if (brightness < 0.62) return "morna";
  return "luminosa";
}

function describeTexture(texture: number, density: number): string {
  const v = texture * 0.7 + density * 0.3;
  if (v < 0.12) return "lisa";
  if (v < 0.22) return "aveludada";
  if (v < 0.34) return "granulada";
  return "áspera";
}

function describeForm(sections: Section[], hasLyrics: boolean, duration: number): string {
  const total = formatDuration(duration);
  if (!hasLyrics) return total;
  const choruses = sections.filter((s) => s.kind === "refrão").length;
  if (!choruses) return `${sections.length} partes · ${total}`;
  return `${choruses} ${choruses === 1 ? "refrão" : "refrões"} · ${total}`;
}

/** Cor de cada tipo de trecho, tirada da paleta da capa. */
function sectionColor(kind: SectionKind, colors: string[]): string {
  const pick = (i: number) => colors[i % colors.length];
  switch (kind) {
    case "refrão":
      return pick(0);
    case "verso":
      return pick(1);
    case "ponte":
      return pick(2);
    case "instrumental":
      return pick(3);
    default:
      return pick(colors.length - 1);
  }
}

export function buildDna(input: DnaInput): Dna {
  const { song, sound, sections, palette } = input;
  const duration = Math.max(input.duration, 1);
  const seed = hashString(`${song.id}:${song.title}:${song.artist}`);
  const random = seeded(seed);

  const tonic = sound?.key.tonic ?? seed % 12;
  const keyColor = SCRIABIN[tonic];

  const { background, ink } = atmosphere(palette);
  const dark = relativeLuminance(background) < 0.3;
  const minRingContrast = 2.6;

  const count = Math.round(Math.min(76, Math.max(44, duration / 3.4)));
  const frames = sound?.frames ?? [];
  const spacing = (1 - CORE_RADIUS) / count;
  const rings: Ring[] = [];

  for (let i = 0; i < count; i++) {
    const time = ((i + 0.5) / count) * duration;
    const section = sectionAt(sections, time);
    const position = time / duration;

    const { rms, brightness, texture, flux, chroma } = windowOf(frames, position, count, random);

    // Intensidade: o som da prévia, moldado pela forma da música inteira.
    const fadeIn = Math.min(1, position / 0.04 + 0.35);
    const fadeOut = Math.min(1, (1 - position) / 0.05 + 0.3);
    const energy = Math.min(1.25, (0.35 + rms * 0.75) * SECTION_ENERGY[section.kind] * fadeIn * fadeOut);

    const profile = profileOf(chroma);
    const color = ringColor(sectionColor(section.kind, palette.colors), keyColor, chroma, brightness, background, minRingContrast);

    const prev = rings[rings.length - 1];
    rings.push({
      time: round(time, 2),
      radius: round(CORE_RADIUS + spacing * (i + 0.5), 4),
      width: round(spacing * Math.min(0.95, 0.22 + energy * 0.68), 4),
      color,
      profile,
      wobble: round(Math.min(1, texture * 1.4 + flux * 0.5 + (sound?.dynamics ?? 0.4) * 0.25)),
      harmonics: [2 + Math.floor(random() * 3), 3 + Math.floor(random() * 4), round(random() * Math.PI * 2), round(random() * Math.PI * 2)],
      section: section.kind,
      boundary: Boolean(prev && prev.section !== section.kind),
      glow: section.kind === "refrão" && dark,
    });
  }

  const readings: Reading[] = [
    { label: "Tom", value: sound ? keyName(sound.key) : "—" },
    { label: "Luz", value: sound ? describeLight(sound.brightness) : "—" },
    { label: "Textura", value: sound ? describeTexture(sound.texture, sound.density) : "—" },
    { label: "Forma", value: describeForm(sections, input.hasLyrics, duration) },
  ];

  return {
    song,
    kind: input.kind ?? "song",
    duration,
    rings,
    sections,
    background,
    ink,
    core: pushToContrast(keyColor, background, 1.6),
    rotation: round((seed % 360) * (Math.PI / 180)),
    readings,
  };
}
