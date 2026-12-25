import { describe, expect, it } from "vitest";
import type { SoundProfile } from "../analysis";
import { buildRitualAura, buildSynastryAura, buildTrackAura, type Aura, type AuraTrackInput } from "../aura";
import { hslToHex } from "../color";
import { seeded } from "../hash";
import { APART, ARCS, COLORS, echoes, EPITHETS, GESTURES, HUES, LIGHTS, MESSAGES, MODES, NEAR, NOUNS, PAIR_EPITHETS, PAIR_NOUNS, SHADES, TEXTURES, TRIO_HUES, TRIOS, VOICES, VOWS } from "../lexicon";
import { paletteFromPixels, type Palette } from "../palette";
import { ANGEL_NUMBERS, quillOf, READING_LIMIT, TITLE_LIMIT } from "../symbols";

type Shelf = readonly string[] | { [name: string]: Shelf };
const all = (shelf: Shelf): string[] => (Array.isArray(shelf) ? [...shelf] : Object.values(shelf as Record<string, Shelf>).flatMap(all));
const uniques = (values: string[]) => new Set(values).size;
const sentencesOf = (reading: string) => reading.match(/[^.]+\./g)!.map((sentence) => sentence.trim());

function studio(seed: number) {
  const random = seeded(seed);
  const between = (min: number, max: number) => min + random() * (max - min);
  const chroma = new Array<number>(12).fill(1 / 12);
  let id = seed * 1000;
  const sound = (overrides: Partial<SoundProfile> = {}): SoundProfile => {
    const bands = { bass: between(0.62, 0.9), mid: between(0.62, 0.86), treble: between(0.2, 0.79) };
    return {
      frames: Array.from({ length: 6 }, () => ({ rms: 0.5, brightness: 0.9, texture: 0.7, flux: 0.2, chroma, ...bands })),
      frameRate: 20,
      key: { tonic: Math.floor(random() * 12), mode: random() < 0.5 ? "maior" : "menor", confidence: random() },
      chroma,
      loudness: 0.8,
      dynamics: between(0.14, 0.6),
      brightness: between(0.82, 0.97),
      texture: between(0.35, 1),
      pulse: random() < 0.2 ? 0 : between(60, 180),
      pulseConfidence: random(),
      density: between(0.15, 1),
      bands,
      ...overrides,
    };
  };
  const palette = (): Palette => {
    const pixels: number[] = [];
    for (let part = 0; part < 3; part++) {
      const value = parseInt(hslToHex({ h: random() * 360, s: random(), l: between(0.1, 0.9) }).slice(1), 16);
      for (let i = 0; i < 30; i++) pixels.push(value >> 16, (value >> 8) & 255, value & 255, 255);
    }
    return paletteFromPixels(pixels);
  };
  const track = (profile: SoundProfile | null = sound(), cover = palette()): AuraTrackInput => ({
    song: { id: String((id += 7)), title: "Faixa", artist: "Aura" },
    duration: between(120, 480),
    sound: profile,
    palette: cover,
  });
  return { sound, palette, track };
}

const many = (count: number, make: () => Aura) => Array.from({ length: count }, make);
const MAKERS = {
  track: ({ track }: ReturnType<typeof studio>, mute: boolean) => buildTrackAura(track(mute ? null : undefined)),
  synastry: ({ track }: ReturnType<typeof studio>, mute: boolean) => buildSynastryAura([track(mute ? null : undefined), track(mute ? null : undefined)]),
  ritual: ({ track }: ReturnType<typeof studio>, mute: boolean) => buildRitualAura([track(mute ? null : undefined), track(mute ? null : undefined), track(mute ? null : undefined)]),
};
const KINDS = Object.keys(MAKERS) as (keyof typeof MAKERS)[];

describe("variedade simbólica", () => {
  it.each(KINDS.flatMap((kind) => [[kind, false], [kind, true]] as const))("dá leituras próprias a cem perfis distintos: %s, só capa %s", (kind, mute) => {
    const set = studio(mute ? 512 : 256);
    const symbols = many(100, () => MAKERS[kind](set, mute)).map((aura) => aura.symbols);
    expect(uniques(symbols.map(({ archetype }) => archetype))).toBeGreaterThanOrEqual(90);
    expect(uniques(symbols.map(({ reading }) => reading))).toBeGreaterThanOrEqual(90);
  });

  it("separa músicas de som e capa idênticos pela assinatura de cada uma", () => {
    const { sound, palette, track } = studio(77);
    const [profile, cover] = [sound(), palette()];
    const symbols = many(500, () => buildTrackAura(track(profile, cover))).map((aura) => aura.symbols);
    expect(uniques(symbols.map(({ archetype }) => archetype))).toBeGreaterThan(400);
    expect(uniques(symbols.map(({ reading }) => reading))).toBeGreaterThan(460);
  });

  it("fecha o mesmo número de muitas maneiras", () => {
    for (const number of ANGEL_NUMBERS) expect(uniques(MESSAGES[number])).toBeGreaterThanOrEqual(12);
    const { track } = studio(88);
    const closings = new Map<string, Set<string>>();
    for (const { symbols } of many(900, () => buildTrackAura(track()))) {
      closings.set(symbols.number, (closings.get(symbols.number) ?? new Set()).add(sentencesOf(symbols.reading)[1]));
    }
    expect(closings.size).toBe(ANGEL_NUMBERS.length);
    for (const set of closings.values()) expect(set.size).toBeGreaterThanOrEqual(10);
  });

  it("mantém um repertório amplo, sem verbetes repetidos", () => {
    for (const [shelf, least] of [[NOUNS, 144], [EPITHETS, 144], [PAIR_NOUNS, 90], [PAIR_EPITHETS, 120], [MESSAGES, 168], [VOICES, 48], [LIGHTS, 36]] as const) {
      const words = all(shelf);
      expect(words.length).toBeGreaterThanOrEqual(least);
      expect(uniques(words)).toBe(words.length);
    }
  });
});

describe("cuidado editorial", () => {
  const PHRASES = [MESSAGES, GESTURES, TEXTURES, MODES, COLORS, SHADES, TRIOS, TRIO_HUES, ARCS, NEAR, APART, HUES, VOWS].flatMap(all);
  const symbolsOf = (seed: number, count: number) => {
    const set = studio(seed);
    return KINDS.flatMap((kind) => many(count, () => MAKERS[kind](set, false)).concat(many(count / 4, () => MAKERS[kind](set, true)))).map((aura) => ({ kind: aura.kind, source: aura.source, ...aura.symbols }));
  };

  it("nunca passa do teto de tamanho do cartão e da tela", () => {
    for (const { kind, archetype, reading } of symbolsOf(1301, 320)) {
      expect(archetype.length).toBeLessThanOrEqual(TITLE_LIMIT);
      expect(archetype.split(" ").length).toBeGreaterThanOrEqual(2);
      expect(archetype.split(" ").length).toBeLessThanOrEqual(4);
      expect(reading.length).toBeLessThanOrEqual(READING_LIMIT[kind]);
      expect(sentencesOf(reading)).toHaveLength(2);
    }
  });

  it("sempre tem um fecho que cabe, mesmo depois da abertura mais longa", () => {
    const longest = (options: string[]) => Math.max(...options.map((option) => option.length));
    const scene = longest(all(VOICES)) + longest(all(LIGHTS)) + 3;
    const fits = (opening: number, closings: readonly string[], limit: number) => closings.filter((closing) => opening + 1 + closing.length <= limit).length;
    for (const number of ANGEL_NUMBERS) {
      expect(fits(Math.max(scene, longest([GESTURES, TEXTURES, MODES, COLORS, SHADES].flatMap(all))), MESSAGES[number], READING_LIMIT.track)).toBeGreaterThanOrEqual(5);
      expect(fits(longest([TRIOS, TRIO_HUES, ARCS].flatMap(all)), MESSAGES[number], READING_LIMIT.ritual)).toBeGreaterThanOrEqual(5);
      expect(fits(longest([NEAR, APART, HUES].flatMap(all)), MESSAGES[number], READING_LIMIT.synastry)).toBeGreaterThanOrEqual(5);
    }
    expect(longest([TRIOS, TRIO_HUES].flatMap(all)) + 1 + longest(all(ARCS))).toBeLessThanOrEqual(READING_LIMIT.ritual);
    for (const vows of Object.values(VOWS)) expect(fits(longest([NEAR, APART, HUES].flatMap(all)), vows, READING_LIMIT.synastry)).toBeGreaterThanOrEqual(5);
  });

  it("não repete na frase uma palavra que já está no título", () => {
    expect(echoes("Maré de Sal", "A maré devolve tudo.")).toBe(true);
    expect(echoes("Fogueira de Outono", "O resto é com o fogo.")).toBe(true);
    expect(echoes("Móbile à Meia-Luz", "Tudo reluz.")).toBe(true);
    expect(echoes("Sino da Madrugada", "Duas madrugadas depois.")).toBe(true);
    expect(echoes("Poço de Giz", "As duas pousam com a mesma delicadeza.")).toBe(false);
    const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z]{4,}/g) ?? [];
    const functional = new Set(["antes", "entre", "duas", "dois"]);
    const phrases = [...PHRASES, ...all(VOICES), ...all(LIGHTS)].map((text) => ({ text, words: new Set(plain(text)) }));
    const missed: string[] = [];
    for (const part of [NOUNS, EPITHETS, PAIR_NOUNS, PAIR_EPITHETS].flatMap(all)) {
      const words = plain(part).filter((word) => !functional.has(word));
      for (const { text, words: said } of phrases) if (words.some((word) => said.has(word)) && !echoes(part, text)) missed.push(`${part} / ${text}`);
    }
    expect(missed).toEqual([]);
    expect(symbolsOf(2207, 240).filter(({ archetype, reading }) => echoes(archetype, reading))).toEqual([]);
  });

  it("não abre as duas frases do mesmo jeito nem casa título e complemento redundantes", () => {
    const entry = (text: string) => text.split(" ", 2).join(" ");
    for (const { archetype, reading } of symbolsOf(3301, 200)) {
      const [first, second] = sentencesOf(reading);
      expect(entry(first)).not.toBe(entry(second));
      const [noun, ...rest] = archetype.split(" ");
      expect(echoes(noun, rest.join(" "))).toBe(false);
    }
  });

  it("escreve cada frase com um só ponto final e sem sobras", () => {
    for (const phrase of PHRASES) {
      expect(phrase).toMatch(/^[A-ZÀ-Ú][^.!?…]+\.$/);
      expect(phrase).not.toMatch(/\s{2}|\s[.,;:]/);
    }
  });

  it("só fala do que viu quando a leitura vem da capa", () => {
    for (const { source, kind, reading } of symbolsOf(4409, 160)) {
      if (source !== "seed") continue;
      expect(reading).toMatch(/cor|cores|tons|tinta|capa|moldura/i);
      expect(reading).not.toMatch(/\b(grave|graves|agudos?|som|acordes?|melodia|timbre|batida|ritmo|compasso)\b/i);
      if (kind === "ritual") expect(all(TRIO_HUES)).toContain(sentencesOf(reading)[0]);
    }
  });
});

describe("determinismo", () => {
  it("repete a leitura da mesma escolha e muda com a ordem", () => {
    const { track } = studio(5501);
    let changed = 0;
    for (let i = 0; i < 40; i++) {
      const [a, b, c] = [track(), track(), track()];
      expect(buildTrackAura(a).symbols).toEqual(buildTrackAura(a).symbols);
      expect(buildSynastryAura([a, b]).symbols).toEqual(buildSynastryAura([a, b]).symbols);
      expect(buildRitualAura([a, b, c]).symbols).toEqual(buildRitualAura([a, b, c]).symbols);
      if (buildSynastryAura([a, b]).symbols.reading !== buildSynastryAura([b, a]).symbols.reading) changed++;
      if (buildRitualAura([a, b, c]).symbols.reading !== buildRitualAura([c, b, a]).symbols.reading) changed++;
    }
    expect(changed).toBeGreaterThan(76);
  });

  it("prefere a opção livre de eco, mas nunca fica sem resposta", () => {
    const quill = quillOf("prova");
    expect(quill.draw("fecho", ["A maré subiu.", "O sino tocou."], { beside: ["Maré de Sal"] })).toBe("O sino tocou.");
    expect(quill.draw("fecho", ["A maré subiu."], { beside: ["Maré de Sal"] })).toBe("A maré subiu.");
    expect(quill.draw("fecho", ["Uma frase comprida demais.", "Curta."], { room: 8 })).toBe("Curta.");
    expect(quill.title(["Farol"], ["de Farol Baixo", "de Sépia"])).toBe("Farol de Sépia");
  });
});
