import { describe, expect, it } from "vitest";
import type { SoundProfile } from "../analysis";
import { buildRitualAura, buildSynastryAura, buildTrackAura, encodeRitualIds, encodeSynastryIds, parseRitualIds, parseSynastryIds, type Aura, type AuraTrackInput } from "../aura";
import { hexToOklch, hslToHex } from "../color";
import { seeded } from "../hash";
import { APART, EPITHETS, NEAR, TRIOS } from "../lexicon";
import { paletteFromPixels, type Palette } from "../palette";
import { worstContrast } from "../ink";
import { ANGEL_NUMBERS } from "../symbols";

function makeSound(overrides: Partial<SoundProfile> = {}): SoundProfile {
  const bands = overrides.bands ?? { bass: 0.79, mid: 0.76, treble: 0.49 };
  const chroma = new Array<number>(12).fill(1 / 12);
  return {
    frames: Array.from({ length: 40 }, (_, i) => ({ rms: (i % 10) / 10, brightness: 0.9, texture: 0.7, flux: (i % 4) / 4, chroma, ...bands })),
    frameRate: 20,
    key: { tonic: 9, mode: "menor", confidence: 0.9 },
    chroma,
    loudness: 0.8,
    dynamics: 0.33,
    brightness: 0.9,
    texture: 0.72,
    pulse: 100,
    pulseConfidence: 0.8,
    density: 0.58,
    bands,
    ...overrides,
  };
}

function solidPalette(...parts: [string, number][]): Palette {
  const pixels: number[] = [];
  for (const [hex, count] of parts) {
    const value = parseInt(hex.slice(1), 16);
    for (let i = 0; i < count; i++) pixels.push((value >> 16) & 255, (value >> 8) & 255, value & 255, 255);
  }
  return paletteFromPixels(pixels);
}

const VIVID = solidPalette(["#1b2a4a", 600], ["#f2c14e", 200], ["#e86a92", 120], ["#5ad1c4", 80]);

const makeTrack = (id: string, sound: SoundProfile | null = makeSound(), palette = VIVID, duration = 220): AuraTrackInput => ({
  song: { id, title: `Faixa ${id}`, artist: "Aura" },
  duration,
  sound,
  palette,
});

const CALM = makeSound({
  bands: { bass: 0.6, mid: 0.78, treble: 0.1 },
  brightness: 0.77,
  texture: 0.05,
  dynamics: 0.6,
  density: 0.2,
  pulse: 0,
  pulseConfidence: 0.05,
  key: { tonic: 5, mode: "menor", confidence: 0.8 },
});
const FIERCE = makeSound({
  bands: { bass: 0.88, mid: 0.74, treble: 0.78 },
  brightness: 0.97,
  texture: 0.99,
  dynamics: 0.15,
  density: 1,
  pulse: 140,
  pulseConfidence: 0.95,
  key: { tonic: 11, mode: "maior", confidence: 0.8 },
});

const colorsOf = ({ field }: Aura) => [...new Set([...field.layers.map((layer) => layer.color), field.surface])];

function expectReadable(aura: Aura) {
  const colors = colorsOf(aura);
  expect(colors.length).toBeGreaterThanOrEqual(3);
  expect(colors.length).toBeLessThanOrEqual(4);
  expect(worstContrast(aura.field.ink, colors)).toBeGreaterThanOrEqual(4.5);
  expect(worstContrast(aura.field.inkSoft, colors)).toBeGreaterThanOrEqual(4.5);
  expect(worstContrast(aura.field.focusRing, colors)).toBeGreaterThanOrEqual(4.5);
  expect(worstContrast(aura.field.hairline, colors)).toBeGreaterThanOrEqual(3);
}

function expectAlive({ field }: Aura) {
  expect(field.layers.length).toBeGreaterThanOrEqual(3);
  expect(field.layers.length).toBeLessThanOrEqual(5);
  expect(field.layers.reduce((sum, layer) => sum + layer.weight, 0)).toBeCloseTo(1, 6);
  for (const layer of field.layers) {
    expect(hexToOklch(layer.color).c).toBeGreaterThan(0.02);
    for (const value of [layer.x, layer.y, layer.depth, layer.phase]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  }
}

const MAX_READING = 140;

describe("aura de uma música", () => {
  it("é determinística", () => {
    expect(JSON.stringify(buildTrackAura(makeTrack("101")))).toBe(JSON.stringify(buildTrackAura(makeTrack("101"))));
  });

  it("entrega número, arquétipo e uma leitura breve", () => {
    for (const [id, sound] of [["1", CALM], ["2", FIERCE], ["3", makeSound()], ["4", null]] as const) {
      const { symbols } = buildTrackAura(makeTrack(id, sound));
      expect(ANGEL_NUMBERS).toContain(symbols.number);
      expect(Object.keys(symbols).sort()).toEqual(["archetype", "number", "reading"]);
      const words = symbols.archetype.split(" ").length;
      expect(words).toBeGreaterThanOrEqual(2);
      expect(words).toBeLessThanOrEqual(4);
      expect(symbols.archetype.length).toBeLessThanOrEqual(26);
      const sentences = symbols.reading.match(/[.!?](\s|$)/g) ?? [];
      expect(sentences).toHaveLength(2);
      expect(symbols.reading.length).toBeLessThanOrEqual(MAX_READING);
      expect(JSON.stringify(symbols)).not.toMatch(/undefined|NaN/);
    }
  });

  it("mantém a leitura curta em qualquer combinação de som, capa e encontro", () => {
    const random = seeded(2024);
    const readings = new Set<string>();
    for (let i = 0; i < 700; i++) {
      const sound = () =>
        random() < 0.2
          ? null
          : makeSound({
              bands: { bass: 0.5 + random() * 0.5, mid: 0.5 + random() * 0.5, treble: random() },
              brightness: 0.8 + random() * 0.2,
              texture: random(),
              dynamics: random(),
              density: random(),
              pulse: random() < 0.3 ? 0 : 60 + random() * 110,
              pulseConfidence: random(),
            });
      const track = (n: number) => makeTrack(String(9000 + i * 3 + n), sound(), solidPalette([hslToHex({ h: random() * 360, s: random(), l: random() }), 200]));
      const { reading } = i % 2 ? buildTrackAura(track(0)).symbols : buildRitualAura([track(0), track(1), track(2)]).symbols;
      expect(reading.length).toBeLessThanOrEqual(MAX_READING);
      expect(reading.length).toBeGreaterThan(35);
      expect(reading.match(/\.(\s|$)/g)).toHaveLength(2);
      readings.add(reading);
    }
    expect(readings.size).toBeGreaterThan(300);
  });

  it("traduz perfis opostos em leituras e movimentos opostos", () => {
    const calm = buildTrackAura(makeTrack("7", CALM));
    const fierce = buildTrackAura(makeTrack("7", FIERCE));
    expect(EPITHETS.low.slow).toContain(calm.symbols.archetype.split(" ").slice(1).join(" "));
    expect(EPITHETS.high.fast).toContain(fierce.symbols.archetype.split(" ").slice(1).join(" "));
    expect(fierce.symbols.reading).not.toBe(calm.symbols.reading);
    for (const name of ["breathRate", "driftSpeed", "turbulence", "glow", "grain"] as const) {
      expect(fierce.field.motion[name]).toBeGreaterThan(calm.field.motion[name]);
    }
  });

  it("usa respiração calma quando não há pulso confiável", () => {
    const calm = buildTrackAura(makeTrack("8", makeSound({ pulse: 0, pulseConfidence: 0 }))).field.motion.breathRate;
    expect(buildTrackAura(makeTrack("8", makeSound({ pulse: 170, pulseConfidence: 0.05 }))).field.motion.breathRate).toBe(calm);
    expect(buildTrackAura(makeTrack("8", makeSound({ pulse: 170, pulseConfidence: 0.9 }))).field.motion.breathRate).toBeGreaterThan(calm);
  });

  it("não deixa um pulso duvidoso mudar a leitura", () => {
    const silent = buildTrackAura(makeTrack("9", makeSound({ pulse: 0, pulseConfidence: 0.05 })));
    const doubtful = buildTrackAura(makeTrack("9", makeSound({ pulse: 173, pulseConfidence: 0.05 })));
    expect(doubtful.symbols).toEqual(silent.symbols);
  });

  it("expõe os quadros para a animação acompanhar o som", () => {
    const { field } = buildTrackAura(makeTrack("10"));
    expect(field.frames).toHaveLength(40);
    expect(field.frameRate).toBe(20);
    expect(Object.keys(field.frames[0]).sort()).toEqual(["bass", "flux", "mid", "rms", "treble"]);
  });

  it("assume com honestidade quando não houve áudio", () => {
    const aura = buildTrackAura(makeTrack("11", null));
    expect(aura).toMatchObject({ source: "seed", audioCoverage: 0 });
    expect(aura.field.frames).toEqual([]);
    expect(aura.symbols.reading).toMatch(/cor|cores|tons|capa|tinta/);
    expect(aura.symbols.reading).not.toMatch(/grave|agudo|\bsom\b/i);
    expect(buildTrackAura(makeTrack("11"))).toMatchObject({ source: "audio", audioCoverage: 1 });
    expect(buildTrackAura(makeTrack("11", makeSound({ frames: [] }))).source).toBe("seed");
  });
});

describe("números angelicais", () => {
  const random = seeded(2026);
  const between = (min: number, max: number) => min + random() * (max - min);
  const profiles = Array.from({ length: 600 }, (_, i) =>
    makeTrack(
      String(1000 + i * 37),
      makeSound({
        bands: { bass: between(0.62, 0.9), mid: between(0.62, 0.86), treble: between(0.2, 0.79) },
        brightness: between(0.82, 0.97),
        texture: between(0.35, 1),
        dynamics: between(0.14, 0.6),
        density: between(0.15, 1),
        pulse: random() < 0.2 ? 0 : between(60, 180),
        pulseConfidence: random(),
        key: { tonic: Math.floor(random() * 12), mode: random() < 0.5 ? "maior" : "menor", confidence: random() },
      }),
      VIVID,
      between(120, 480),
    ),
  );
  const tally = (inputs: AuraTrackInput[]) => {
    const counts = new Map<string, number>();
    for (const input of inputs) {
      const { number } = buildTrackAura(input).symbols;
      counts.set(number, (counts.get(number) ?? 0) + 1);
    }
    return counts;
  };

  it("aparecem todos, sem concentração, em perfis variados", () => {
    const counts = tally(profiles);
    expect(counts.size).toBe(ANGEL_NUMBERS.length);
    expect(Math.max(...counts.values())).toBeLessThan(profiles.length * 0.2);
    expect(Math.min(...counts.values())).toBeGreaterThan(profiles.length * 0.02);
  });

  it("continuam variados sem áudio ou com perfis iguais", () => {
    for (const sound of [null, makeSound()]) {
      const counts = tally(profiles.map((input) => ({ ...input, sound })));
      expect(counts.size).toBeGreaterThanOrEqual(10);
      expect(Math.max(...counts.values())).toBeLessThan(profiles.length * 0.3);
    }
  });

  it("respondem ao caráter do som", () => {
    const calm = tally(profiles.map((input) => ({ ...input, sound: CALM })));
    const fierce = tally(profiles.map((input) => ({ ...input, sound: FIERCE })));
    expect(calm.get("777") ?? 0).toBeGreaterThan((fierce.get("777") ?? 0) * 3);
    expect(fierce.get("111") ?? 0).toBeGreaterThan((calm.get("111") ?? 0) * 3);
  });
});

describe("singularidade", () => {
  const random = seeded(909);
  const between = (min: number, max: number) => min + random() * (max - min);
  const varied = (id: string) =>
    makeTrack(
      id,
      makeSound({
        bands: { bass: between(0.62, 0.9), mid: between(0.62, 0.86), treble: between(0.2, 0.79) },
        brightness: between(0.82, 0.97),
        texture: between(0.35, 1),
        dynamics: between(0.14, 0.6),
        density: between(0.15, 1),
        pulse: between(60, 180),
        pulseConfidence: random(),
        key: { tonic: Math.floor(random() * 12), mode: random() < 0.5 ? "maior" : "menor", confidence: random() },
      }),
      VIVID,
      between(120, 480),
    );
  const count = (values: string[]) => {
    const counts = new Map<string, number>();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    return counts;
  };
  const splitTitle = (archetype: string) => [archetype.split(" ")[0], archetype.split(" ").slice(1).join(" ")];

  it("não repete arquétipos, substantivos nem finais em mil perfis variados", () => {
    const symbols = Array.from({ length: 1000 }, (_, i) => buildTrackAura(varied(String(70_000 + i * 13))).symbols);
    expect(new Set(symbols.map(({ archetype }) => archetype)).size).toBeGreaterThan(940);
    expect(new Set(symbols.map(({ reading }) => reading)).size).toBeGreaterThan(960);
    for (const part of [0, 1]) {
      const counts = count(symbols.map(({ archetype }) => splitTitle(archetype)[part]));
      expect(counts.size).toBeGreaterThan(65);
      expect(Math.max(...counts.values())).toBeLessThan(45);
    }
    expect(Math.max(...count(symbols.map(({ number }) => number)).values())).toBeLessThan(140);
  });

  it("continua diversa quando várias músicas soam igual", () => {
    const tone = makeSound({ bands: { bass: 0.7, mid: 0.98, treble: 0.05 }, brightness: 0.7, texture: 0.02, dynamics: 0.33, density: 0.1, pulse: 0, pulseConfidence: 0 });
    const symbols = Array.from({ length: 1000 }, (_, i) => buildTrackAura(makeTrack(String(1_500_000_001 + i), tone)).symbols);
    expect(Math.max(...count(symbols.map(({ number }) => number)).values())).toBeLessThan(300);
    for (const part of [0, 1]) expect(Math.max(...count(symbols.map(({ archetype }) => splitTitle(archetype)[part])).values())).toBeLessThan(80);
  });

  it("não usa o mesmo final em faixas de luz ou ritmo diferentes", () => {
    const owners = new Map<string, Set<string>>();
    for (const brightness of [0.8, 0.9, 0.99]) {
      for (const density of [0, 1]) {
        for (let i = 0; i < 300; i++) {
          const { archetype } = buildTrackAura(makeTrack(String(90_000 + i), makeSound({ brightness, density, pulse: 0 }))).symbols;
          const ending = splitTitle(archetype)[1];
          owners.set(ending, (owners.get(ending) ?? new Set()).add(`${brightness}:${density}`));
        }
      }
    }
    expect(owners.size).toBe(144);
    expect([...owners.values()].every((ranges) => ranges.size === 1)).toBe(true);
  });
});

describe("campo de cor", () => {
  it("abre a aura em matizes perceptíveis, do véu ao núcleo", () => {
    const random = seeded(77);
    for (let i = 0; i < 80; i++) {
      const palette = solidPalette([hslToHex({ h: random() * 360, s: 0.3 + random() * 0.7, l: 0.15 + random() * 0.7 }), 300]);
      const { layers } = buildTrackAura(makeTrack(String(8000 + i), null, palette)).field;
      const [core, halo, veil] = ["core", "halo", "veil"].map((role) => hexToOklch(layers.find((layer) => layer.role === role)!.color));
      const gap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
      expect(Math.max(gap(core.h, veil.h), gap(core.h, halo.h), gap(halo.h, veil.h))).toBeGreaterThan(40);
      expect(core.l).toBeGreaterThanOrEqual(halo.l - 0.005);
      expect(core.l - veil.l).toBeGreaterThan(0.06);
      expect(layers.filter((layer) => layer.role === "core")).toHaveLength(1);
    }
  });

  it("dá vida a capas de uma cor só, cinzas, pretas ou brancas", () => {
    for (const hex of ["#808080", "#000000", "#ffffff", "#2b2b2b", "#7a2020"]) {
      const palette = solidPalette([hex, 400]);
      expect(palette.swatches.slice(1).every((swatch) => swatch.weight === 0)).toBe(true);
      for (const sound of [makeSound(), null]) {
        const aura = buildTrackAura(makeTrack("21", sound, palette));
        expectAlive(aura);
        expect(aura.field.layers.some((layer) => layer.origin === "derived")).toBe(true);
      }
    }
  });

  it("preserva as cores vivas da capa", () => {
    const { layers } = buildTrackAura(makeTrack("22")).field;
    expect(layers.filter((layer) => layer.origin === "cover").length).toBeGreaterThanOrEqual(3);
  });

  it("mantém o texto legível em capas claras, médias e escuras", () => {
    const covers = [
      solidPalette(["#fdfdfc", 500], ["#e7d4cb", 200], ["#a68678", 100]),
      solidPalette(["#878787", 500], ["#b0b0b0", 200], ["#5a5a5a", 100]),
      solidPalette(["#030304", 500], ["#262929", 200], ["#39140b", 40]),
      solidPalette(["#ffe600", 500], ["#00e5ff", 300], ["#ff00aa", 200]),
      VIVID,
    ];
    for (const palette of covers) expectReadable(buildTrackAura(makeTrack("23", makeSound(), palette)));
  });

  it("mantém contraste e vida em paletas sorteadas", () => {
    const random = seeded(99);
    for (let i = 0; i < 150; i++) {
      const parts = Array.from({ length: 4 }, (): [string, number] => [hslToHex({ h: random() * 360, s: random(), l: random() }), 20 + Math.floor(random() * 200)]);
      const aura = buildTrackAura(makeTrack(String(5000 + i), i % 3 ? makeSound() : null, solidPalette(...parts)));
      expectReadable(aura);
      expectAlive(aura);
    }
  });
});

describe("ritual de três músicas", () => {
  const similar = [makeTrack("31"), makeTrack("32"), makeTrack("33")] as const;
  const opposed = [
    makeTrack("41", CALM, solidPalette(["#2d4573", 300], ["#45648b", 200])),
    makeTrack("42", FIERCE, solidPalette(["#ff6a00", 300], ["#ffd000", 200])),
    makeTrack("43", makeSound({ key: { tonic: 3, mode: "maior", confidence: 1 }, bands: { bass: 0.5, mid: 0.9, treble: 0.3 }, dynamics: 1 })),
  ] as const;

  it("é determinístico e respeita a ordem das escolhas", () => {
    const aura = buildRitualAura(opposed);
    expect(JSON.stringify(buildRitualAura(opposed))).toBe(JSON.stringify(aura));
    expect(aura.tracks.map((track) => track.song.id)).toEqual(["41", "42", "43"]);
    const reversed = buildRitualAura([opposed[2], opposed[1], opposed[0]]);
    expect(reversed.id).toBe("43-42-41");
    expect(JSON.stringify(reversed.field.layers)).not.toBe(JSON.stringify(aura.field.layers));
  });

  it("separa convergência de contraste", () => {
    const together = buildRitualAura(similar);
    const apart = buildRitualAura(opposed);
    expect(together.relation?.kind).toBe("convergence");
    expect(apart.relation?.kind).toBe("contrast");
    expect(together.relation!.affinity).toBeGreaterThan(apart.relation!.affinity);
    expect(together.symbols.reading).not.toBe(apart.symbols.reading);
    const speaks = (tracks: readonly AuraTrackInput[], kind: keyof typeof TRIOS) =>
      Array.from({ length: 30 }, (_, i) => buildRitualAura(tracks.map((track, n) => ({ ...track, song: { ...track.song, id: String(4000 + i * 3 + n) } })) as [AuraTrackInput, AuraTrackInput, AuraTrackInput]).symbols.reading).filter((reading) => TRIOS[kind].some((phrase) => reading.startsWith(phrase))).length;
    expect(speaks(similar, "convergence")).toBeGreaterThan(8);
    expect(speaks(similar, "contrast")).toBe(0);
    expect(speaks(opposed, "contrast")).toBeGreaterThan(8);
    expect(speaks(opposed, "convergence")).toBe(0);
  });

  it("descreve o percurso entre a primeira e a última escolha", () => {
    const rising = buildRitualAura([makeTrack("51", CALM), makeTrack("52"), makeTrack("53", FIERCE)]);
    const falling = buildRitualAura([makeTrack("53", FIERCE), makeTrack("52"), makeTrack("51", CALM)]);
    expect(rising.relation?.arc?.direction).toBe("up");
    expect(falling.relation?.arc?.direction).toBe("down");
  });

  it("dá o mesmo espaço a cada música no campo", () => {
    const aura = buildRitualAura(opposed);
    expectAlive(aura);
    expectReadable(aura);
    for (const track of [0, 1, 2]) {
      const share = aura.field.layers.filter((layer) => layer.track === track).reduce((sum, layer) => sum + layer.weight, 0);
      expect(share).toBeCloseTo(1 / 3, 6);
    }
  });

  it("informa a origem do som faixa a faixa", () => {
    const [a, b, c] = similar;
    const mute = (track: AuraTrackInput) => ({ ...track, sound: null });
    expect(buildRitualAura([a, b, c])).toMatchObject({ source: "audio", audioCoverage: 1 });
    const partial = buildRitualAura([a, mute(b), c]);
    expect(partial.source).toBe("partial");
    expect(partial.audioCoverage).toBeCloseTo(2 / 3, 6);
    expect(partial.tracks.map((track) => track.source)).toEqual(["audio", "seed", "audio"]);
    expect(buildRitualAura([a, mute(b), mute(c)]).source).toBe("partial");
    const silent = buildRitualAura([mute(a), mute(b), mute(c)]);
    expect(silent).toMatchObject({ source: "seed", audioCoverage: 0 });
    expect(silent.field.frames).toEqual([]);
    expectAlive(silent);
  });

  it("aproxima andamentos em oitavas diferentes", () => {
    const at = (id: string, pulse: number) => makeTrack(id, makeSound({ pulse, pulseConfidence: 1 }));
    const folded = buildRitualAura([at("61", 80), at("62", 160), at("63", 80)]).field.motion.breathRate;
    const plain = buildRitualAura([at("61", 80), at("62", 80), at("63", 80)]).field.motion.breathRate;
    expect(folded).toBeCloseTo(plain, 4);
  });

  it("sobrevive a três capas iguais e sem cor", () => {
    const gray = solidPalette(["#808080", 400]);
    const aura = buildRitualAura([makeTrack("71", null, gray), makeTrack("72", null, gray), makeTrack("73", null, gray)]);
    expectAlive(aura);
    expectReadable(aura);
  });

  it("recusa músicas repetidas ou identificadores inválidos", () => {
    expect(() => buildRitualAura([similar[0], similar[0], similar[1]])).toThrow(RangeError);
    expect(() => buildRitualAura([similar[0], similar[1], makeTrack("abc")])).toThrow(RangeError);
  });
});

describe("sinastria de duas músicas", () => {
  const random = seeded(515);
  const between = (min: number, max: number) => min + random() * (max - min);
  const anySound = () =>
    makeSound({
      bands: { bass: between(0.62, 0.9), mid: between(0.62, 0.86), treble: between(0.2, 0.79) },
      brightness: between(0.82, 0.97),
      texture: between(0.35, 1),
      dynamics: between(0.14, 0.6),
      density: between(0.15, 1),
      pulse: between(60, 180),
      pulseConfidence: random(),
      key: { tonic: Math.floor(random() * 12), mode: random() < 0.5 ? "maior" : "menor", confidence: random() },
    });
  const anyPalette = () => solidPalette([hslToHex({ h: random() * 360, s: random(), l: random() }), 200], [hslToHex({ h: random() * 360, s: random(), l: random() }), 120]);
  const NIGHT = solidPalette(["#0b1530", 300], ["#1b3a8a", 200]);
  const DAWN = solidPalette(["#ffd9a0", 300], ["#f7a8b8", 200]);

  it("é determinística, respeita a ordem e guarda as duas músicas", () => {
    const pair = [makeTrack("81", CALM, NIGHT), makeTrack("82", FIERCE, DAWN)] as const;
    const aura = buildSynastryAura(pair);
    expect(JSON.stringify(buildSynastryAura(pair))).toBe(JSON.stringify(aura));
    expect(aura).toMatchObject({ kind: "synastry", id: "81-82" });
    expect(aura.tracks.map((track) => track.song.id)).toEqual(["81", "82"]);
    expect(buildSynastryAura([pair[1], pair[0]]).id).toBe("82-81");
  });

  it("mantém harmonia, contraste e um polo de luz para cada música", () => {
    const polarities = new Set<string>();
    for (let i = 0; i < 120; i++) {
      const aura = buildSynastryAura([makeTrack(String(20_000 + i * 2), i % 3 ? anySound() : null, anyPalette()), makeTrack(String(20_001 + i * 2), i % 4 ? anySound() : null, anyPalette())]);
      expectReadable(aura);
      expectAlive(aura);
      polarities.add(aura.field.polarity);
      const core = aura.field.layers.find((layer) => layer.role === "core")!;
      const halo = aura.field.layers.find((layer) => layer.role === "halo")!;
      expect(new Set([core.track, halo.track])).toEqual(new Set([0, 1]));
      expect((core.x - halo.x) * (core.track - halo.track)).toBeGreaterThan(0);
    }
    expect(polarities.size).toBe(2);
  });

  it("costura capas opostas sem passar por marrom ou oliva", () => {
    for (const [a, b] of [["#e01f35", "#1fb45a"], ["#ff6a00", "#2a4fe0"], ["#5c5200", "#8a2be2"]]) {
      const { field } = buildSynastryAura([makeTrack("83", null, solidPalette([a, 300])), makeTrack("84", null, solidPalette([b, 300]))]);
      for (const { color } of field.layers) {
        const { l, h } = hexToOklch(color);
        if (field.polarity === "deep") expect(l > 0.3 && h > 58 && h < 128).toBe(false);
      }
    }
  });

  it("informa com honestidade de onde veio a leitura", () => {
    const [a, b] = [makeTrack("85", CALM), makeTrack("86", FIERCE)];
    const mute = (track: AuraTrackInput) => ({ ...track, sound: null });
    expect(buildSynastryAura([a, b])).toMatchObject({ source: "audio", audioCoverage: 1 });
    for (const [pair, source, audioCoverage] of [[[a, mute(b)], "partial", 0.5], [[mute(a), mute(b)], "seed", 0]] as const) {
      const aura = buildSynastryAura([pair[0], pair[1]]);
      expect(aura).toMatchObject({ source, audioCoverage });
      expect(aura.symbols.reading).toMatch(/cor|cores|tons|tinta|capa|moldura/);
      expect(aura.symbols.reading).not.toMatch(/passo|nota|\btom\b|desafina|\bsom\b/);
    }
  });

  it("lê proximidade e tensão de formas diferentes", () => {
    const near = buildSynastryAura([makeTrack("87", CALM, NIGHT), makeTrack("88", CALM, NIGHT)]);
    const far = buildSynastryAura([makeTrack("87", CALM, NIGHT), makeTrack("88", FIERCE, DAWN)]);
    expect(near.relation?.kind).toBe("convergence");
    expect(far.relation?.kind).toBe("contrast");
    expect(Object.values(NEAR).flat().some((phrase) => near.symbols.reading.startsWith(phrase))).toBe(true);
    expect(Object.values(APART).flatMap(({ rising, falling }) => [...rising, ...falling]).some((phrase) => far.symbols.reading.startsWith(phrase))).toBe(true);
  });

  it("diz qual das duas traz cada qualidade, conforme a ordem", () => {
    const read = (first: SoundProfile, second: SoundProfile) => Array.from({ length: 80 }, (_, i) => buildSynastryAura([makeTrack(String(30_000 + i * 2), first), makeTrack(String(30_001 + i * 2), second)]).symbols.reading).join(" ");
    const growing = /A primeira é véspera|A primeira traz a sombra|A primeira espera na porta|A primeira é margem|A primeira é seda|A primeira é água parada|A primeira é vela/;
    const fading = /A primeira é meio-dia|A primeira acende o sol|A primeira corre|A primeira é vento|A primeira arranha|A primeira é areia|A primeira é âncora/;
    expect(read(CALM, FIERCE)).toMatch(growing);
    expect(read(CALM, FIERCE)).not.toMatch(fading);
    expect(read(FIERCE, CALM)).toMatch(fading);
    expect(read(FIERCE, CALM)).not.toMatch(growing);
  });

  it("não se repete em mil encontros e mantém a leitura breve", () => {
    const symbols = Array.from({ length: 1000 }, (_, i) => buildSynastryAura([makeTrack(String(40_000 + i * 2), i % 5 ? anySound() : null), makeTrack(String(40_001 + i * 2), anySound())]).symbols);
    const tallyOf = (values: string[]) => Math.max(...values.reduce((counts, value) => counts.set(value, (counts.get(value) ?? 0) + 1), new Map<string, number>()).values());
    expect(new Set(symbols.map(({ archetype }) => archetype)).size).toBeGreaterThan(900);
    expect(new Set(symbols.map(({ reading }) => reading)).size).toBeGreaterThan(900);
    expect(tallyOf(symbols.map(({ number }) => number))).toBeLessThan(180);
    expect(tallyOf(symbols.map(({ archetype }) => archetype))).toBeLessThan(15);
    for (const { archetype, reading } of symbols) {
      expect(archetype.length).toBeLessThanOrEqual(27);
      expect(reading.length).toBeLessThanOrEqual(MAX_READING);
      expect(reading.match(/\.(\s|$)/g)).toHaveLength(2);
    }
  });

  it("valida o endereço de duas músicas diferentes", () => {
    expect(encodeSynastryIds(["1513009450", "159293848"])).toBe("1513009450-159293848");
    expect(parseSynastryIds("1513009450-159293848")).toEqual(["1513009450", "159293848"]);
    for (const value of [null, undefined, "", "1", "1-1", "1-2-3", "1-abc", "0-1", "1--2", "-1-2", "1-2/"]) expect(parseSynastryIds(value)).toBeNull();
    expect(() => buildSynastryAura([makeTrack("89"), makeTrack("89")])).toThrow(RangeError);
  });
});

describe("identificador do ritual", () => {
  it("vai e volta sem perder a ordem", () => {
    const ids = ["1513009450", "159293848", "797107951"];
    const encoded = encodeRitualIds(ids);
    expect(encoded).toBe("1513009450-159293848-797107951");
    expect(parseRitualIds(encoded)).toEqual(ids);
    expect(encodeURIComponent(encoded!)).toBe(encoded);
  });

  it("rejeita entradas malformadas", () => {
    for (const value of [null, undefined, "", "1-2", "1-2-3-4", "1-1-2", "1-2-abc", "1--2", "0-1-2", "01-2-3", " 1-2-3", "1-2-3/", "1-2-1234567890123456", "1,2,3", "-1-2-3"]) {
      expect(parseRitualIds(value)).toBeNull();
    }
    expect(encodeRitualIds(["1", "2"])).toBeNull();
    expect(encodeRitualIds(["1", "2", "2"])).toBeNull();
  });
});
