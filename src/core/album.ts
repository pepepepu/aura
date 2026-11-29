/**
 * DNA de um álbum: cada faixa vira uma faixa de anéis, da primeira (no centro)
 * à última (na borda). A espessura de cada faixa segue a duração da música.
 */

import type { SoundProfile } from "./analysis";
import { CORE_RADIUS, atmosphere, formatDuration, profileOf, ringColor, round, seeded, windowOf, type Dna, type Ring } from "./dna";
import { SCRIABIN, keyName, PITCH_NAMES } from "./harmony";
import { hashString } from "./hash";
import type { Section } from "./lyrics";

export interface AlbumTrack {
  title: string;
  duration: number; // segundos
  sound: SoundProfile | null;
}

export interface AlbumInput {
  album: { id: string; title: string; artist: string };
  tracks: AlbumTrack[];
  palette: { dominant: string; colors: string[] };
}

function mostCommon<T>(items: T[]): T | undefined {
  const counts = new Map<T, number>();
  let best: T | undefined;
  let bestCount = 0;
  for (const item of items) {
    const n = (counts.get(item) ?? 0) + 1;
    counts.set(item, n);
    if (n > bestCount) {
      best = item;
      bestCount = n;
    }
  }
  return best;
}

export function buildAlbumDna({ album, tracks, palette }: AlbumInput): Dna {
  const seed = hashString(`album:${album.id}:${album.title}`);
  const random = seeded(seed);
  const { background, ink } = atmosphere(palette);
  const valid = tracks.filter((t) => t.duration > 0);
  const total = valid.reduce((sum, t) => sum + t.duration, 0) || 1;
  const count = Math.round(Math.min(120, Math.max(48, valid.length * 7)));
  const spacing = (1 - CORE_RADIUS) / count;

  // Quantos anéis cada faixa recebe (no mínimo 2), proporcional à duração.
  const share = valid.map((t) => Math.max(2, Math.round((t.duration / total) * count)));
  let excess = share.reduce((a, b) => a + b, 0) - count;
  for (let i = share.length - 1; excess !== 0 && i >= 0; i = (i - 1 + share.length) % share.length) {
    if (excess > 0 && share[i] > 2) {
      share[i]--;
      excess--;
    } else if (excess < 0) {
      share[i]++;
      excess++;
    }
    if (i === 0 && excess > 0 && share.every((n) => n <= 2)) break;
  }

  const rings: Ring[] = [];
  const marks: NonNullable<Dna["marks"]> = [];
  const sections: Section[] = [];
  let elapsed = 0;
  valid.forEach((track, t) => {
    const n = share[t];
    const keyColor = SCRIABIN[track.sound?.key.tonic ?? (seed + t) % 12];
    const base = palette.colors[t % palette.colors.length];
    marks.push({ start: elapsed, end: elapsed + track.duration, label: track.title });
    sections.push({ kind: t % 2 ? "ponte" : "verso", start: elapsed, end: elapsed + track.duration, repeats: 1 });
    for (let k = 0; k < n; k++) {
      const position = (k + 0.5) / n;
      const w = windowOf(track.sound?.frames ?? [], position, n, random);
      const edge = Math.min(1, position / 0.15 + 0.4, (1 - position) / 0.15 + 0.4);
      const energy = Math.min(1.2, (0.35 + w.rms * 0.75) * edge);
      const index = rings.length;
      rings.push({
        time: round(elapsed + position * track.duration, 2),
        radius: round(CORE_RADIUS + spacing * (index + 0.5), 4),
        width: round(spacing * Math.min(0.95, 0.22 + energy * 0.68), 4),
        color: ringColor(base, keyColor, w.chroma, w.brightness, background, 2.6),
        profile: profileOf(w.chroma),
        wobble: round(Math.min(1, w.texture * 1.4 + w.flux * 0.5 + (track.sound?.dynamics ?? 0.4) * 0.25)),
        harmonics: [2 + Math.floor(random() * 3), 3 + Math.floor(random() * 4), round(random() * Math.PI * 2), round(random() * Math.PI * 2)],
        section: t % 2 ? "ponte" : "verso",
        boundary: k === 0 && t > 0,
        glow: false,
      });
    }
    elapsed += track.duration;
  });

  const keys = valid.filter((t) => t.sound).map((t) => keyName(t.sound!.key));
  const tonics = valid.filter((t) => t.sound).map((t) => t.sound!.key.tonic);
  const bright = valid.filter((t) => t.sound).map((t) => t.sound!.brightness);
  const avgBright = bright.length ? bright.reduce((a, b) => a + b, 0) / bright.length : 0.5;
  const uniqueKeys = new Set(keys).size;

  return {
    song: { id: album.id, title: album.title, artist: album.artist },
    kind: "album",
    duration: total,
    rings,
    sections,
    marks,
    background,
    ink,
    core: SCRIABIN[mostCommon(tonics) ?? seed % 12],
    rotation: round((seed % 360) * (Math.PI / 180)),
    readings: [
      { label: "Tom", value: mostCommon(keys) ?? PITCH_NAMES[seed % 12] },
      { label: "Tons", value: keys.length ? `${uniqueKeys} ${uniqueKeys === 1 ? "tom" : "tons"}` : "—" },
      { label: "Luz", value: avgBright < 0.45 ? "sombria" : avgBright < 0.58 ? "morna" : "luminosa" },
      { label: "Forma", value: `${valid.length} faixas · ${formatDuration(total)}` },
    ],
  };
}
