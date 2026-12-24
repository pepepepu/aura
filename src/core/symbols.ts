import type { SoundProfile } from "./analysis";
import { hexToHsl } from "./color";
import { FIFTHS, type Key } from "./harmony";
import { hashString, seeded } from "./hash";
import type { Palette, Swatch } from "./palette";

export const ANGEL_NUMBERS = ["111", "222", "333", "444", "555", "666", "777", "888", "999", "1010", "1111", "1212"] as const;
export type AngelNumber = (typeof ANGEL_NUMBERS)[number];

export const MIN_TRUSTED_PULSE = 0.25;
const LEVEL_EDGE = 0.35;

const AXES = ["weight", "body", "air", "light", "grain", "swing", "motion"] as const;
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

function harmonicDistance(a: Key, b: Key): number {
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
const NUMBER_CHANCE = 0.32;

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
    const draw = clamp(seeded(hashString(`${essence.seed}:${number}`))(), 1e-9, 1 - 1e-9);
    const chance = -Math.log(-Math.log(draw));
    const score = dot / Math.sqrt(norm) + resonance + chance * NUMBER_CHANCE;
    if (score > bestScore) {
      bestScore = score;
      best = number;
    }
  });
  return best;
}

const MESSAGES: Record<AngelNumber, string[]> = {
  "111": ["O que você repete em silêncio já começou a tomar forma.", "Um começo discreto pede a sua atenção inteira.", "Escolha bem o primeiro pensamento: ele abre a porta."],
  "222": ["Nem tudo precisa de força; algumas coisas só pedem companhia.", "O equilíbrio chega quando você para de medir.", "Confie no que cresce devagar, a dois."],
  "333": ["Há algo em você querendo virar voz.", "Diga do seu jeito, mesmo que saia torto.", "A alegria também é uma forma de coragem."],
  "444": ["O chão que você procura já está sob os seus pés.", "Fique: há abrigo no que é constante.", "O que sustenta você quase nunca faz barulho."],
  "555": ["A mudança já entrou; falta só abrir espaço.", "Solte o mapa por um instante e sinta o vento.", "O que se move em você não é desordem, é passagem."],
  "666": ["Volte para o corpo antes de voltar para a pressa.", "Cuidar do que pesa também é um jeito de seguir.", "Olhe com ternura para o que ficou fora do lugar."],
  "777": ["O que você pressente não precisa de prova hoje.", "O silêncio está respondendo; escute mais um pouco.", "Há um saber antigo por baixo da sua dúvida."],
  "888": ["O que você ofereceu ao mundo está fazendo a curva de volta.", "Receba sem pedir desculpas.", "A fartura começa quando o ritmo encontra o corpo."],
  "999": ["Encerrar também é um gesto de amor.", "Deixe ir o que já terminou de ensinar.", "O fim que você adia está guardando lugar para o novo."],
  "1010": ["Você acordou para algo que sempre esteve ali.", "Respire: a próxima versão de você já sabe o caminho.", "O leve também é profundo."],
  "1111": ["Por um instante, dentro e fora dizem a mesma coisa.", "Preste atenção: este momento está olhando de volta.", "O sinal que você esperava tem a sua própria voz."],
  "1212": ["Um passo sincero vale mais que a estrada inteira.", "Você está mais perto de casa do que imagina.", "Continue: o caminho está aprendendo o seu nome."],
};

const NOUNS: Record<"weight" | "body" | "air" | "rough" | "soft" | "swing", string[]> = {
  weight: ["Raiz", "Maré", "Gruta", "Trovão"],
  body: ["Voz", "Casa", "Abraço", "Fogueira"],
  air: ["Vento", "Faísca", "Asa", "Constelação"],
  rough: ["Brasa", "Tempestade", "Areia", "Labareda"],
  soft: ["Névoa", "Orvalho", "Lago", "Véu"],
  swing: ["Onda", "Relâmpago", "Farol", "Eclipse"],
};

const EPITHETS: Record<Level, { slow: string[]; fast: string[] }> = {
  low: { slow: ["da Madrugada", "em Repouso", "de Inverno", "em Segredo"], fast: ["de Meia-Noite", "em Fuga", "de Asfalto", "sem Lua"] },
  mid: { slow: ["de Outono", "de Sal", "em Suspensão", "de Âmbar"], fast: ["em Travessia", "de Cobre", "em Órbita", "de Estrada"] },
  high: { slow: ["da Manhã", "de Vidro", "ao Sol", "de Domingo"], fast: ["em Festa", "de Meio-Dia", "de Ouro", "de Verão"] },
};

type Voice = "bass" | "mid" | "treble" | "balance";

const VOICES: Record<Voice, string[]> = {
  bass: ["O grave chega primeiro", "Os graves seguram a casa", "Há um peso bom embaixo de tudo"],
  mid: ["Tudo acontece na altura da voz", "O som chega perto, como um segredo", "O calor mora no meio"],
  treble: ["Os agudos abrem as janelas", "O som mora no alto, quase no ar", "Um brilho fino corre pelas bordas"],
  balance: ["Nenhum som disputa lugar aqui", "Tudo encontra a própria altura", "Cada som respira no seu canto"],
};

const LIGHTS: Record<Level, string[]> = {
  low: ["e a luz fica baixa", "e a sombra tem lugar na mesa", "e o brilho é por dentro"],
  mid: ["e a luz entra de lado", "com claridade de fim de tarde", "e a luz vem sem pressa"],
  high: ["e a luz entra sem pedir", "com o dia inteiro aceso", "e quase tudo reluz"],
};

const GESTURES = {
  floating: ["Não há relógio aqui, só respiração.", "O tempo afrouxa e você cabe inteiro nele."],
  wide: ["O silêncio também toca aqui.", "Ela recua para depois tomar a sala."],
  running: ["O corpo entende antes da cabeça.", "Quem fica parado também está dançando."],
  walking: ["O passo é firme, sem alarde.", "Cada volta traz você um pouco mais para perto."],
  resting: ["Fique mais um pouco; ela não tem pressa.", "O gesto é pequeno e chega longe."],
};

const RELATIONS: Record<RelationKind, string[]> = {
  convergence: ["As três falam a mesma língua.", "Você pediu a mesma coisa de três jeitos.", "As três cabem no mesmo abraço."],
  passage: ["As três são cômodos da mesma casa.", "Entre uma canção e outra existe uma ponte.", "As três se encontram e seguem viagem."],
  contrast: ["As três discordam, e é aí que a aura acende.", "Você cabe em três climas ao mesmo tempo.", "Do atrito entre as três nasce a cor."],
};

const ARCS = {
  light: { up: "O caminho vai da sombra à claridade.", down: "O caminho vai da claridade à sombra." },
  motion: { up: "Começa em repouso e termina em movimento.", down: "Começa em movimento e termina em repouso." },
  weight: { up: "Desce aos poucos, até encontrar chão.", down: "Vai perdendo peso, até flutuar." },
};

const COLORS = {
  warm: ["Há calor guardado nesses tons.", "Os tons quentes pedem proximidade."],
  cool: ["Os tons frios abrem distância, e nela cabe ar.", "Há água nessas cores, funda e quieta."],
  neutral: ["São tons de quem prefere sugerir.", "A cor quase some, e o que fica é presença."],
};

const temperatureOf = ({ warmth, chroma }: CoverTone) => (chroma < 0.08 || Math.abs(warmth) < 0.2 ? "neutral" : warmth > 0 ? "warm" : "cool");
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

function nounFamily(axes: Axes): keyof typeof NOUNS {
  const pulls: [keyof typeof NOUNS, number][] = [
    ["weight", axes.weight],
    ["body", axes.body],
    ["air", axes.air],
    ["rough", axes.grain],
    ["soft", -axes.grain],
    ["swing", axes.swing],
  ];
  return pulls.reduce((best, item) => (item[1] > best[1] ? item : best))[0];
}

function gestureOf({ axes, pulse }: Essence): keyof typeof GESTURES {
  if (levelOf(axes.swing) === "high") return "wide";
  if (!pulse) return levelOf(axes.motion) === "high" ? "running" : "floating";
  const motion = levelOf(axes.motion);
  return motion === "high" ? "running" : motion === "low" ? "resting" : "walking";
}

export function readSymbols(essence: Essence, relation?: Relation): SymbolicReading {
  const { axes, cover, heard } = essence;
  const random = seeded(hashString(`symbols:${essence.seed}`));
  const pick = <T,>(options: readonly T[]): T => options[Math.floor(random() * options.length)];

  const number = angelNumberOf(essence, relation ? 3 : 1);
  const message = pick(MESSAGES[number]);
  const light = heard ? levelOf(axes.light) : coverLevel(cover);
  const family = heard ? nounFamily(axes) : pick(["soft", "air", "body"] as const);
  const pace = heard && axes.motion > 0 ? "fast" : "slow";
  const archetype = `${pick(NOUNS[family])} ${pick(EPITHETS[light][pace])}`;

  const scene = `${pick(VOICES[voiceOf(axes)])}, ${pick(LIGHTS[light])}.`;
  const gesture = pick(GESTURES[gestureOf(essence)]);
  const moment = heard ? pick([scene, gesture]) : pick(COLORS[temperatureOf(cover)]);
  const reading = relation ? `${pick(RELATIONS[relation.kind])} ${relation.arc ? ARCS[relation.arc.axis][relation.arc.direction] : message}` : `${moment} ${message}`;

  return { number, archetype, reading };
}
