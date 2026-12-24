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
const FAMILY_CHANCE = 0.34;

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

const MESSAGES: Record<AngelNumber, string[]> = {
  "111": ["Uma ideia sua acaba de acender a primeira lâmpada.", "Sopre de leve: a chama ainda é nova.", "Tudo começa do tamanho de uma semente na mão.", "Há uma página em branco com o seu cheiro.", "O primeiro passo já fez barulho no escuro."],
  "222": ["Duas águas se encontram e nenhuma perde o nome.", "Alguém caminha no seu ritmo, mesmo de longe.", "O fio que une vocês é fino e não arrebenta.", "Deixe a outra metade da mesa posta.", "Há uma mão aberta do outro lado do silêncio."],
  "333": ["Sua voz tem um cômodo que você ainda não abriu.", "Cante baixo; as paredes já conhecem a letra.", "O riso também sabe rezar.", "Diga o nome disso em voz alta e veja o que acende.", "Há três janelas em você, e todas dão para o mar."],
  "444": ["Existe pedra firme debaixo de toda essa água.", "A casa range porque está viva.", "Encoste a testa no tronco e espere.", "O que sustenta você cresce para baixo.", "Quatro paredes, um fogo aceso: é o bastante."],
  "555": ["O vento já escolheu a janela por onde vai entrar.", "Troque de pele sem pedir licença ao inverno.", "A curva esconde a melhor parte da estrada.", "Sua bagagem ficou leve de repente.", "Algo em você já tirou os sapatos para correr."],
  "666": ["Volte para o corpo: ele deixou a luz acesa.", "O que pesa também sabe aquecer.", "Lave o rosto devagar, como quem perdoa.", "Há doçura no fundo da xícara amarga.", "Cuide do bicho cansado que mora no seu peito."],
  "777": ["O que você pressente já tem cheiro de chuva.", "Feche os olhos: o escuro sabe ler.", "Uma porta antiga reconheceu os seus passos.", "O silêncio está virado para você.", "Há uma resposta que só vem quando ninguém pergunta."],
  "888": ["O que você plantou no escuro está dando fruta.", "A maré devolve tudo com juros de sal.", "Abra as mãos: a colheita não cabe em punho fechado.", "O rio aprendeu o caminho de volta até você.", "Há mel demais para uma colher tão pequena."],
  "999": ["Apague a última vela e repare: ainda há luz.", "O barco já partiu; o cais pode descansar.", "Dobre essa saudade e guarde com alfazema.", "Toda folha que cai conhece o chão pelo nome.", "O fim também tem um lado de dentro."],
  "1010": ["Você acordou dentro de um sonho mais nítido.", "O ar mudou de cor e só você notou.", "Entre um suspiro e outro cabe um céu inteiro.", "O leve também deixa pegada.", "Alguma coisa em você já aprendeu a flutuar."],
  "1111": ["Dois espelhos se olham e você passa no meio.", "O instante piscou para você.", "Hoje a coincidência usa o seu perfume.", "Há um fio aceso entre o que você pensa e o que vem.", "O relógio parou só para ouvir com você."],
  "1212": ["A estrada já decorou o som dos seus passos.", "Falta uma esquina para o cheiro de casa.", "Ande como quem leva uma vela acesa.", "O horizonte deu um passo na sua direção.", "Há poeira de estrela na sola do seu sapato."],
};

type Family = "weight" | "body" | "air" | "rough" | "soft" | "swing";

const NOUNS: Record<Family, string[]> = {
  weight: ["Raiz", "Maré", "Gruta", "Trovão", "Âncora", "Montanha", "Poço", "Basalto", "Sino", "Tambor", "Baobá", "Abismo"],
  body: ["Fogueira", "Colmeia", "Ninho", "Lareira", "Romã", "Cântaro", "Quintal", "Jangada", "Figueira", "Tear", "Morada", "Alaúde"],
  air: ["Asa", "Constelação", "Cometa", "Andorinha", "Pluma", "Sopro", "Libélula", "Pólen", "Flauta", "Vaga-lume", "Cristal", "Gaivota"],
  rough: ["Brasa", "Tempestade", "Labareda", "Ferrugem", "Cacto", "Cinza", "Vulcão", "Espinho", "Duna", "Granito", "Faísca", "Lobo"],
  soft: ["Névoa", "Orvalho", "Lago", "Véu", "Musgo", "Seda", "Pérola", "Lírio", "Nenúfar", "Mariposa", "Garoa", "Magnólia"],
  swing: ["Onda", "Relâmpago", "Farol", "Eclipse", "Pêndulo", "Cascata", "Miragem", "Espiral", "Trapézio", "Penhasco", "Clarão", "Balanço"],
};

const EPITHETS: Record<Level, { slow: string[]; fast: string[] }> = {
  low: {
    slow: ["da Madrugada", "de Inverno", "em Silêncio", "sob a Neve", "de Veludo", "à Meia-Luz", "de Ardósia", "de Água Funda", "atrás da Porta", "de Nanquim", "do Porão", "sem Testemunha"],
    fast: ["de Meia-Noite", "sem Lua", "de Asfalto", "em Fuga", "de Carvão", "na Contramão", "de Obsidiana", "do Subsolo", "de Aço Frio", "entre Sombras", "de Tinta Preta", "à Queima-Roupa"],
  },
  mid: {
    slow: ["de Outono", "de Sal", "de Âmbar", "de Papel", "ao Entardecer", "de Argila", "à Deriva", "de Canela", "de Incenso", "de Chuva Fina", "de Tamarindo", "em Suspensão"],
    fast: ["em Travessia", "de Cobre", "em Órbita", "de Estrada", "de Pólvora", "na Ventania", "de Açafrão", "do Cais", "em Revoada", "de Vinil", "da Fronteira", "de Terra Vermelha"],
  },
  high: {
    slow: ["da Manhã", "de Vidro", "de Domingo", "de Leite", "de Porcelana", "ao Sol", "de Giz", "de Marfim", "de Primavera", "à Janela", "de Madrepérola", "de Linho Branco"],
    fast: ["de Meio-Dia", "de Verão", "de Ouro", "em Festa", "de Carnaval", "de Girassol", "de Fósforo", "de Limão", "em Chamas", "de Confete", "de Mercúrio", "no Auge"],
  },
};

type Voice = "bass" | "mid" | "treble" | "balance";

const VOICES: Record<Voice, string[]> = {
  bass: ["O grave chega antes da porta", "Um tambor enterrado marca o chão", "Os graves seguram a casa", "O som anda descalço no porão", "Há um peso bom embaixo de tudo"],
  mid: ["O som chega à altura da boca", "Tudo soa ao alcance da mão", "O calor mora no meio do som", "A melodia encosta o ombro no seu", "O som fala perto, quase na pele"],
  treble: ["Os agudos riscam o vidro", "O som mora no alto, quase no ar", "Um brilho fino corre pelas bordas", "Há agulhas de luz no topo do som", "Os agudos abrem as janelas"],
  balance: ["Nenhum som disputa lugar", "Graves e agudos dormem na mesma cama", "O som se equilibra num fio", "Tudo encontra a própria altura", "Cada som respira no seu canto"],
};

const LIGHTS: Record<Level, string[]> = {
  low: ["e a luz fica baixa", "com a sombra à mesa", "e o brilho é por dentro", "sob um céu de tinta", "à luz de uma vela só"],
  mid: ["e a luz entra de lado", "em fim de tarde", "e a luz vem sem pressa", "com sol entre as folhas", "em cor de chá"],
  high: ["e a luz entra sem pedir", "com o dia todo aceso", "e quase tudo reluz", "sob um sol de cal", "e até a sombra é clara"],
};

const GESTURES = {
  floating: ["Não há relógio aqui, só respiração.", "O tempo afrouxa e você cabe inteiro nele.", "A música paira, sem tocar o chão.", "Tudo gira devagar, como poeira na luz."],
  wide: ["O silêncio também toca aqui.", "Ela recua para depois tomar a sala.", "Entre o sussurro e o grito há uma escada.", "A música prende o ar e depois transborda."],
  running: ["O corpo entende antes da cabeça.", "Quem fica parado também está dançando.", "Há cavalos soltos debaixo do ritmo.", "O pulso corre com os cabelos ao vento."],
  walking: ["O passo é firme, sem alarde.", "A música anda ao seu lado na calçada.", "O ritmo balança como rede na varanda.", "Cada volta traz você mais para perto."],
  resting: ["Fique mais um pouco; ela não tem pressa.", "O gesto é pequeno e chega longe.", "A música dorme com um olho aberto.", "O som se deita e o quarto escuta."],
};

const RELATIONS: Record<RelationKind, string[]> = {
  convergence: ["As três falam a mesma língua.", "As três bebem da mesma fonte.", "Três velas, uma só chama.", "As três nasceram na mesma estação.", "Você pediu a mesma coisa de três jeitos.", "Três vozes dividem um só fôlego."],
  passage: ["As três são cômodos da mesma casa.", "Entre uma canção e outra existe uma ponte.", "As três se passam uma lanterna acesa.", "Três margens dividem o mesmo rio.", "Uma canção deixa a porta aberta para a outra.", "As três seguem o mesmo cometa."],
  contrast: ["As três discordam, e é aí que a aura acende.", "Três climas moram sob a sua pele.", "Do atrito entre as três nasce a cor.", "Três bússolas apontam para nortes diferentes.", "Sal, fogo e seda dividem a mesma mesa.", "As três se estranham como luas rivais."],
};

const ARCS = {
  light: { up: ["O caminho vai da sombra à claridade.", "Começa no porão e termina no telhado."], down: ["O caminho vai da claridade à sombra.", "Começa ao sol e termina à luz de velas."] },
  motion: { up: ["Começa em repouso e termina em movimento.", "O que era passo vira corrida."], down: ["Começa em movimento e termina em repouso.", "O que era corrida vira rede."] },
  weight: { up: ["Desce aos poucos, até encontrar chão.", "A cada canção, a âncora afunda mais."], down: ["Vai perdendo peso, até flutuar.", "A cada canção, sobra mais céu."] },
};

const COLORS = {
  warm: ["Há brasa guardada nesses tons.", "Os tons quentes pedem proximidade.", "Essas cores têm febre mansa.", "A capa arde baixo, como forno de pão."],
  cool: ["Os tons frios abrem distância, e nela cabe ar.", "Há água nessas cores, funda e quieta.", "Essas cores respiram embaixo d’água.", "A capa guarda o frio bonito do amanhecer."],
  neutral: ["São tons de quem prefere sugerir.", "A cor quase some, e o que fica é presença.", "Essas cores falam em voz de fumaça.", "A capa guarda a cor debaixo da língua."],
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
  const pace = heard && axes.motion > 0 ? "fast" : "slow";
  const archetype = `${pick(NOUNS[familyOf(essence)])} ${pick(EPITHETS[light][pace])}`;

  const scene = `${pick(VOICES[voiceOf(axes)])}, ${pick(LIGHTS[light])}.`;
  const gesture = pick(GESTURES[gestureOf(essence)]);
  const moment = heard ? pick([scene, gesture]) : pick(COLORS[temperatureOf(cover)]);
  const reading = relation ? `${pick(RELATIONS[relation.kind])} ${relation.arc ? pick(ARCS[relation.arc.axis][relation.arc.direction]) : message}` : `${moment} ${message}`;

  return { number, archetype, reading };
}
