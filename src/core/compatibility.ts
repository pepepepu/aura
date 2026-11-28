import { colorDistance, mixHex } from "./color";
import type { PersonAuraInput, Song } from "./types";

export interface CompatibilityTier {
  title: string;
  text: string;
}

export interface CompatibilityResult {
  /** Nota exibida, de 40 a 99. */
  score: number;
  /** Afinidade das cores das capas, de 0 a 1. */
  colorAffinity: number;
  /** Afinidade de gêneros, de 0 a 1. */
  genreAffinity: number;
  /** Uma cor por música (a cor predominante da capa). */
  auraA: string[];
  auraB: string[];
  /** Cores das duas auras misturadas, par a par. */
  blended: string[];
  blendedBackground: string;
  sharedGenres: string[];
  sharedArtists: string[];
  sharedSongs: Song[];
  /** As duas músicas, uma de cada pessoa, com as cores mais parecidas. */
  bestPair: { a: Song; b: Song } | null;
  tier: CompatibilityTier;
}

/** Quanto a distância média de cor pesa até a afinidade cair pela metade (~21 ΔE). */
const COLOR_FALLOFF = 30;
const WEIGHTS = { color: 0.6, genre: 0.3, shared: 0.1 };
const MIN_SCORE = 40;
const MAX_SCORE = 99;

export const TIERS: { min: number; tier: CompatibilityTier }[] = [
  {
    min: 90,
    tier: {
      title: "Almas gêmeas sonoras",
      text: "Suas auras quase se confundem. Vocês ouvem o mundo com a mesma pele, e o silêncio entre uma música e outra também é de vocês.",
    },
  },
  {
    min: 78,
    tier: {
      title: "Mesma frequência",
      text: "Há uma corrente que liga vocês. Uma pode apresentar à outra a próxima música favorita sem nem precisar explicar o porquê.",
    },
  },
  {
    min: 65,
    tier: {
      title: "Harmonia em construção",
      text: "As cores conversam, mas cada uma guarda tons que a outra ainda não conhece. É o tipo de encontro que rende playlists novas.",
    },
  },
  {
    min: 52,
    tier: {
      title: "Opostos que se completam",
      text: "Vocês vibram em comprimentos de onda diferentes, e é justamente aí que mora a graça. Onde uma é calma, a outra é tempestade.",
    },
  },
  {
    min: 0,
    tier: {
      title: "Universos paralelos",
      text: "Duas galáxias com leis próprias. Trocar uma música por dia pode ser a aventura mais bonita entre vocês.",
    },
  },
];

export function getTier(score: number): CompatibilityTier {
  return (TIERS.find((t) => score >= t.min) ?? TIERS[TIERS.length - 1]).tier;
}

/** Média das menores distâncias de cada cor de um lado até o outro lado (simétrica). */
export function paletteDistance(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 100;
  const oneWay = (from: string[], to: string[]) =>
    from.reduce(
      (sum, color) => sum + Math.min(...to.map((other) => colorDistance(color, other))),
      0
    ) / from.length;
  return (oneWay(a, b) + oneWay(b, a)) / 2;
}

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

function countBy(values: string[]): Map<string, { label: string; count: number }> {
  const map = new Map<string, { label: string; count: number }>();
  for (const value of values) {
    if (!value) continue;
    const key = normalize(value);
    const entry = map.get(key);
    if (entry) entry.count++;
    else map.set(key, { label: value, count: 1 });
  }
  return map;
}

/** Proporção de gêneros em comum, contando repetições (0 a 1). */
export function genreOverlap(a: string[], b: string[]): { affinity: number; shared: string[] } {
  const countA = countBy(a);
  const countB = countBy(b);
  let overlap = 0;
  const shared: string[] = [];
  for (const [key, entry] of countA) {
    const other = countB.get(key);
    if (other) {
      overlap += Math.min(entry.count, other.count);
      shared.push(entry.label);
    }
  }
  const total = Math.max(a.filter(Boolean).length, b.filter(Boolean).length);
  return { affinity: total ? overlap / total : 0, shared };
}

/** A cor que está, em média, mais perto de todas as outras. */
export function medoid(colors: string[]): string {
  let best = colors[0] ?? "#888888";
  let bestSum = Infinity;
  for (const candidate of colors) {
    const sum = colors.reduce((acc, other) => acc + colorDistance(candidate, other), 0);
    if (sum < bestSum) {
      bestSum = sum;
      best = candidate;
    }
  }
  return best;
}

export function computeCompatibility(
  personA: PersonAuraInput,
  personB: PersonAuraInput
): CompatibilityResult {
  const auraA = personA.palettes.map((p) => p[0]).filter(Boolean);
  const auraB = personB.palettes.map((p) => p[0]).filter(Boolean);
  const allA = personA.palettes.flat();
  const allB = personB.palettes.flat();

  const colorAffinity = Math.exp(-paletteDistance(allA, allB) / COLOR_FALLOFF);

  const genres = genreOverlap(
    personA.songs.map((s) => s.genre),
    personB.songs.map((s) => s.genre)
  );

  const artistsB = new Set(personB.songs.map((s) => normalize(s.artist)));
  const sharedArtists = [
    ...new Set(personA.songs.map((s) => s.artist).filter((a) => artistsB.has(normalize(a)))),
  ];
  const idsB = new Set(personB.songs.map((s) => s.id));
  const sharedSongs = personA.songs.filter((s) => idsB.has(s.id));
  const sharedBonus = Math.min(1, sharedArtists.length * 0.5 + sharedSongs.length * 0.5);

  const raw =
    WEIGHTS.color * colorAffinity +
    WEIGHTS.genre * genres.affinity +
    WEIGHTS.shared * sharedBonus;
  // Toda dupla tem alguma frequência em comum: a nota vai de 40 a 99.
  const score = Math.round(MIN_SCORE + raw * (MAX_SCORE - MIN_SCORE));

  const blended = auraA.map((color) => {
    if (!auraB.length) return color;
    const nearest = auraB.reduce((best, other) =>
      colorDistance(color, other) < colorDistance(color, best) ? other : best
    );
    return mixHex(color, nearest);
  });

  let bestPair: CompatibilityResult["bestPair"] = null;
  let bestDistance = Infinity;
  personA.songs.forEach((songA, i) => {
    personB.songs.forEach((songB, j) => {
      const pa = personA.palettes[i];
      const pb = personB.palettes[j];
      if (!pa?.length || !pb?.length) return;
      const distance = paletteDistance(pa, pb);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestPair = { a: songA, b: songB };
      }
    });
  });

  return {
    score,
    colorAffinity,
    genreAffinity: genres.affinity,
    auraA,
    auraB,
    blended,
    blendedBackground: mixHex(medoid(auraA), medoid(auraB)),
    sharedGenres: genres.shared,
    sharedArtists,
    sharedSongs,
    bestPair,
    tier: getTier(score),
  };
}
