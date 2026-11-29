/**
 * Harmonia: tom, modo e as cores de cada nota.
 *
 * As cores seguem a cromestesia de Scriabin, que associava cada tom a uma cor.
 * O Aura usa essa tradição como ponto de partida e mistura com a paleta da capa.
 */

export const PITCH_NAMES = ["Dó", "Dó♯", "Ré", "Mi♭", "Mi", "Fá", "Fá♯", "Sol", "Lá♭", "Lá", "Si♭", "Si"];

/** Cores de Scriabin por classe de altura (Dó = 0). */
export const SCRIABIN = [
  "#e8202a", // Dó: vermelho
  "#8f2bff", // Dó♯: violeta
  "#ffe23a", // Ré: amarelo
  "#b7468b", // Mi♭: aço, cor de carne
  "#9fd8ff", // Mi: azul esbranquiçado
  "#a3102f", // Fá: vermelho profundo
  "#3f63ff", // Fá♯: azul intenso
  "#ff8a1f", // Sol: laranja
  "#b06cf2", // Lá♭: lilás
  "#2fbf5b", // Lá: verde
  "#a9677c", // Si♭: rosa metálico
  "#5aa6ff", // Si: azul
];

/** Ordem do ciclo de quintas, para notas vizinhas no círculo soarem vizinhas. */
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
  tonic: number; // 0..11
  mode: "maior" | "menor";
  confidence: number; // 0..1
}

/** Estima o tom a partir do croma médio (algoritmo de Krumhansl-Schmuckler). */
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
