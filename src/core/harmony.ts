export const PITCH_NAMES = ["Dó", "Dó♯", "Ré", "Mi♭", "Mi", "Fá", "Fá♯", "Sol", "Lá♭", "Lá", "Si♭", "Si"];

export const SCRIABIN = [
  "#e8202a",
  "#8f2bff",
  "#ffe23a",
  "#b7468b",
  "#9fd8ff",
  "#a3102f",
  "#3f63ff",
  "#ff8a1f",
  "#b06cf2",
  "#2fbf5b",
  "#a9677c",
  "#5aa6ff",
];

export const FIFTHS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];

const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlation(a: number[], b: number[]): number {
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

export interface Key {
  tonic: number;
  mode: "maior" | "menor";
  confidence: number;
}

export function detectKey(chroma: number[]): Key {
  let best: Key = { tonic: 0, mode: "maior", confidence: 0 };
  let bestScore = -Infinity;
  let second = -Infinity;
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const mode of ["maior", "menor"] as const) {
      const profile = mode === "maior" ? MAJOR : MINOR;
      const rotated = profile.map((_, i) => profile[(i - tonic + 12) % 12]);
      const score = correlation(chroma, rotated);
      if (score > bestScore) {
        second = bestScore;
        bestScore = score;
        best = { tonic, mode, confidence: 0 };
      } else if (score > second) {
        second = score;
      }
    }
  }
  best.confidence = Math.max(0, Math.min(1, (bestScore - second) * 6 + bestScore * 0.5));
  return best;
}

export function keyName(key: Key): string {
  return `${PITCH_NAMES[key.tonic]} ${key.mode}`;
}
