import { describe, expect, it } from "vitest";
import type { SoundProfile } from "../analysis";
import { buildRitualAura, buildTrackAura, encodeRitualIds, parseRitualIds, type Aura, type AuraTrackInput } from "../aura";
import { hexToOklch, hslToHex } from "../color";
import { seeded } from "../hash";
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
      expect(words).toBeLessThanOrEqual(3);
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
    expect(calm.symbols.archetype).toMatch(/Madrugada|Repouso|Inverno|Segredo/);
    expect(fierce.symbols.archetype).toMatch(/Festa|Meio-Dia|Ouro|Verão/);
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
    expect(aura.symbols.reading).toMatch(/^(Há calor|Os tons|Há água|São tons|A cor)/);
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

describe("campo de cor", () => {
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
    expect(together.symbols.reading).toMatch(/mesma língua|mesma coisa|mesmo abraço/);
    expect(apart.symbols.reading).toMatch(/discordam|três climas|atrito/);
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
