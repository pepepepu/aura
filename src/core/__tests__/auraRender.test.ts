import { describe, expect, it } from "vitest";
import type { SoundProfile } from "../analysis";
import { buildRitualAura, buildTrackAura, type AuraField, type AuraTrackInput } from "../aura";
import { createAudioSampler, createAuraRenderer, detailSize, GRAIN_PEAK, paintAura, paintGrain, prepareAura, scaleSignal, STILL_TIME, WAVE_SECONDS, type AudioSignal } from "../auraRender";
import { contrastRatio, hexToOklch, hexToRgb, hslToHex, rgbToHex } from "../color";
import { homeFieldFor } from "../home";
import { seeded } from "../hash";
import { GRAIN_AGAINST } from "../ink";
import { paletteFromPixels } from "../palette";

const WIDTH = 26;
const HEIGHT = 48;
const LOUD: AudioSignal = { rms: 1, bass: 1, mid: 1, treble: 1, flux: 1 };

function makePalette(...parts: [string, number][]) {
  const pixels: number[] = [];
  for (const [hex, count] of parts) {
    const { r, g, b } = hexToRgb(hex);
    for (let i = 0; i < count; i++) pixels.push(r, g, b, 255);
  }
  return paletteFromPixels(pixels);
}

function makeSound(overrides: Partial<SoundProfile> = {}): SoundProfile {
  const chroma = new Array<number>(12).fill(1 / 12);
  const bands = { bass: 0.8, mid: 0.76, treble: 0.5 };
  return {
    frames: Array.from({ length: 100 }, (_, i) => ({ rms: (i % 20) / 20, brightness: 0.9, texture: 0.7, flux: (i % 10) / 10, chroma, ...bands, bass: 0.6 + (i % 20) / 50 })),
    frameRate: 20,
    key: { tonic: 7, mode: "maior", confidence: 0.8 },
    chroma,
    loudness: 0.8,
    dynamics: 0.33,
    brightness: 0.9,
    texture: 0.72,
    pulse: 120,
    pulseConfidence: 0.9,
    density: 0.58,
    bands,
    ...overrides,
  };
}

const makeInput = (id: string, palette = makePalette(["#1b2a4a", 500], ["#f2c14e", 200], ["#e86a92", 100]), sound: SoundProfile | null = makeSound()): AuraTrackInput => ({
  song: { id, title: "Faixa", artist: "Aura" },
  duration: 200,
  sound,
  palette,
});

const COVERS = {
  clara: makePalette(["#fdfdfc", 500], ["#e7d4cb", 200], ["#a68678", 100]),
  escura: makePalette(["#030304", 500], ["#1b2748", 100], ["#39140b", 60]),
  saturada: makePalette(["#ffe600", 400], ["#00e5ff", 300], ["#ff00aa", 300]),
  cinza: makePalette(["#808080", 400]),
  preta: makePalette(["#000000", 400]),
  branca: makePalette(["#ffffff", 400]),
};

function paint(field: AuraField, time: number, signal: AudioSignal | null = null, width = WIDTH, height = HEIGHT) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  paintAura(prepareAura(field), { width, height, time, signal }, pixels);
  return pixels;
}

function lowestContrast(field: AuraField, pixels: Uint8ClampedArray): number {
  let lowest = Infinity;
  for (let i = 0; i < pixels.length; i += 4) {
    const point = rgbToHex({ r: pixels[i], g: pixels[i + 1], b: pixels[i + 2] });
    lowest = Math.min(lowest, contrastRatio(field.ink, point), contrastRatio(field.inkSoft, point));
  }
  return lowest;
}

function meanDifference(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

describe("contraste do campo", () => {
  it.each(Object.entries(COVERS))("mantém o texto legível na capa %s em qualquer instante", (_name, palette) => {
    const { field } = buildTrackAura(makeInput("1", palette));
    for (const time of [0, 3.7, STILL_TIME, 41, 600, 86_400]) {
      for (const signal of [null, LOUD]) expect(lowestContrast(field, paint(field, time, signal))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("mantém o teto em paletas e movimentos sorteados", () => {
    const random = seeded(12);
    for (let i = 0; i < 60; i++) {
      const parts = Array.from({ length: 4 }, (): [string, number] => [hslToHex({ h: random() * 360, s: random(), l: random() }), 20 + Math.floor(random() * 200)]);
      const { field } = buildTrackAura(makeInput(String(100 + i), makePalette(...parts)));
      field.motion = { breathRate: random() * 0.4, driftSpeed: random(), turbulence: random(), glow: random(), grain: random() };
      const signal = { rms: random(), bass: random(), mid: random(), treble: random(), flux: random() };
      expect(lowestContrast(field, paint(field, random() * 500, signal))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("mantém cor em toda a tela, sem branco nem preto chapados", () => {
    for (const palette of [COVERS.escura, COVERS.saturada, COVERS.clara]) {
      const pixels = paint(buildTrackAura(makeInput("2", palette)).field, 20, LOUD);
      for (let i = 0; i < pixels.length; i += 4) {
        const { l, c } = hexToOklch(rgbToHex({ r: pixels[i], g: pixels[i + 1], b: pixels[i + 2] }));
        expect(l).toBeGreaterThan(0.1);
        expect(l).toBeLessThan(0.97);
        expect(c).toBeGreaterThan(0.015);
      }
    }
  });

  it("concentra o grão no lado que não disputa com o texto", () => {
    for (const radiant of [false, true]) {
      const tile = new Uint8ClampedArray(64 * 64 * 4);
      paintGrain(tile, 64, radiant);
      const strongest = [0, 0];
      for (let i = 0; i < tile.length; i += 4) strongest[tile[i] === 255 ? 1 : 0] = Math.max(strongest[tile[i] === 255 ? 1 : 0], tile[i + 3]);
      expect(strongest[radiant ? 1 : 0]).toBeGreaterThan(180);
      expect((strongest[radiant ? 0 : 1] / 255) * GRAIN_PEAK).toBeLessThan(GRAIN_AGAINST);
    }
  });
});

describe("núcleo da aura", () => {
  it("irradia atrás da leitura e escurece nas bordas, em pé ou deitado", () => {
    for (const palette of Object.values(COVERS)) {
      const { field } = buildTrackAura(makeInput("5", palette));
      for (const [width, height] of [[26, 48], [64, 40]]) {
        for (const time of [0, STILL_TIME, 60, 900]) {
          const pixels = paint(field, time, null, width, height);
          const light = (x: number, y: number) => {
            const at = (Math.floor(y * (height - 1)) * width + Math.floor(x * (width - 1))) * 4;
            return hexToOklch(rgbToHex({ r: pixels[at], g: pixels[at + 1], b: pixels[at + 2] })).l;
          };
          const center = Math.max(light(0.5, 0.35), light(0.4, 0.42), light(0.6, 0.42), light(0.5, 0.48));
          const edge = (light(0, 0) + light(1, 0) + light(0, 1) + light(1, 1)) / 4;
          expect(center - edge).toBeGreaterThan(field.polarity === "deep" ? 0.15 : 0.04);
        }
      }
    }
  });
});

describe("onda de luz", () => {
  it("nasce no ponto escolhido e volta ao repouso", () => {
    const field = homeFieldFor({ ritual: true, searching: false, covers: [] });
    const draw = (age: number) => {
      const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
      paintAura(prepareAura(field), { width: WIDTH, height: HEIGHT, time: 4, waves: [{ x: 0.5, y: 0.5, age, force: 1 }] }, pixels);
      return pixels;
    };
    const still = paint(field, 4);
    expect(meanDifference(still, draw(0.3))).toBeGreaterThan(0.6);
    expect(draw(WAVE_SECONDS)).toEqual(still);
    expect(lowestContrast(field, draw(0.3))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("movimento do campo", () => {
  const { field } = buildTrackAura(makeInput("3"));

  it("é determinístico no tempo", () => {
    expect(paint(field, 12.34, LOUD)).toEqual(paint(field, 12.34, LOUD));
  });

  it("se move de forma contínua, sem saltos", () => {
    expect(meanDifference(paint(field, 10), paint(field, 16))).toBeGreaterThan(2);
    for (let i = 0; i < 40; i++) expect(meanDifference(paint(field, 10 + i / 60), paint(field, 10 + (i + 1) / 60))).toBeLessThan(1.5);
  });

  it("respira com calma quando não há pulso", () => {
    const calm = buildTrackAura(makeInput("3", undefined, makeSound({ pulse: 0, pulseConfidence: 0 }))).field;
    expect(calm.motion.breathRate).toBeLessThan(field.motion.breathRate);
    expect(meanDifference(paint(calm, 5), paint(calm, 12))).toBeGreaterThan(1);
  });

  it("responde a cada faixa de som", () => {
    const silent = paint(field, 8);
    const none = { rms: 0, bass: 0, mid: 0, treble: 0, flux: 0 };
    for (const name of ["rms", "bass", "mid", "treble", "flux"] as const) expect(meanDifference(silent, paint(field, 8, { ...none, [name]: 1 }))).toBeGreaterThan(0.15);
    expect(paint(field, 8, none)).toEqual(silent);
  });

  it("tolera valores inválidos e parâmetros extremos", () => {
    const extreme: AuraField = { ...field, motion: { breathRate: 5, driftSpeed: 1, turbulence: 1, glow: 1, grain: 1 } };
    const broken = { rms: Number.NaN, bass: Infinity, mid: -4, treble: 9, flux: 2 };
    for (const time of [Number.NaN, Infinity, -30, 1e7]) {
      const pixels = paint(extreme, time, broken);
      expect(lowestContrast(extreme, pixels)).toBeGreaterThanOrEqual(4.5);
      expect(pixels[3]).toBe(255);
    }
  });

  it("mantém a mesma composição em tamanhos diferentes", () => {
    const small = paint(field, 9, null, 24, 48);
    const large = paint(field, 9, null, 48, 96);
    let sum = 0;
    for (let y = 0; y < 48; y++) for (let x = 0; x < 24; x++) for (let c = 0; c < 3; c++) sum += Math.abs(small[(y * 24 + x) * 4 + c] - large[(y * 2 * 48 + x * 2) * 4 + c]);
    expect(sum / (24 * 48 * 3)).toBeLessThan(4);
  });
});

describe("quadros de áudio", () => {
  const frames = Array.from({ length: 60 }, (_, i) => ({ rms: i / 59, bass: i < 30 ? 0.5 : 0.9, mid: 0.7, treble: 0.4, flux: 0.2 }));
  const sample = createAudioSampler({ frames, frameRate: 20 });

  it("interpola entre quadros sem degraus", () => {
    let previous = sample(0)!.rms;
    for (let time = 0.01; time < 2.9; time += 0.01) {
      const current = sample(time)!.rms;
      expect(current).toBeGreaterThanOrEqual(previous - 1e-9);
      expect(current - previous).toBeLessThan(0.03);
      previous = current;
    }
  });

  it("normaliza pela própria música e fica entre 0 e 1", () => {
    expect(sample(0.2)!.bass).toBeCloseTo(0, 5);
    expect(sample(2.6)!.bass).toBeCloseTo(1, 5);
    for (const time of [0, 1, 2.99, 500]) for (const value of Object.values(sample(time)!)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it("devolve nada sem áudio ou sem posição", () => {
    expect(sample(null)).toBeNull();
    expect(sample(-1)).toBeNull();
    expect(sample(Number.NaN)).toBeNull();
    expect(createAudioSampler({ frames: [], frameRate: 20 })(1)).toBeNull();
    expect(createAudioSampler({ frames, frameRate: 0 })(1)).toBeNull();
  });

  it("entra e sai de forma gradual", () => {
    expect(scaleSignal(LOUD, 0)).toBeNull();
    expect(scaleSignal(null, 1)).toBeNull();
    expect(scaleSignal(LOUD, 0.5)).toEqual({ rms: 0.5, bass: 0.5, mid: 0.5, treble: 0.5, flux: 0.5 });
  });
});

describe("desenho em canvas", () => {
  function fakeCanvas(log: string[]) {
    const context = {
      createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: () => log.push("put"),
      drawImage: (...args: unknown[]) => log.push(`draw:${args.slice(1).join(",")}`),
      createPattern: () => ({}),
      fillRect: () => log.push(`grain:${context.globalAlpha.toFixed(3)}`),
      save: () => log.push("save"),
      restore: () => log.push("restore"),
      scale: () => undefined,
      translate: () => undefined,
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "low",
      fillStyle: "",
    };
    return { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement;
  }

  it("limita a resolução interna e preserva a proporção", () => {
    const size = detailSize(1080, 1920, 26_000);
    expect(size.width * size.height).toBeLessThan(27_000);
    expect(size.width / size.height).toBeCloseTo(1080 / 1920, 1);
    expect(detailSize(20, 20)).toEqual({ width: 20, height: 20 });
  });

  it("desenha em qualquer contexto, sem mistura aditiva, e libera a memória", () => {
    const log: string[] = [];
    const created: HTMLCanvasElement[] = [];
    const { field } = buildRitualAura([makeInput("11"), makeInput("12", COVERS.clara), makeInput("13", COVERS.saturada, null)]);
    const renderer = createAuraRenderer(prepareAura(field), () => {
      const canvas = fakeCanvas(log);
      created.push(canvas);
      return canvas;
    });
    const target = fakeCanvas(log).getContext("2d")!;
    renderer.draw(target, { width: 390, height: 844, time: 1, detail: 2_000 });
    renderer.draw(target, { width: 390, height: 844, time: 2, detail: 2_000 });
    expect(target.globalCompositeOperation).toBe("source-over");
    expect(log.filter((entry) => entry === "draw:0,0,390,844")).toHaveLength(2);
    expect(created.length).toBeLessThanOrEqual(3);
    expect(log.filter((entry) => entry === "save").length).toBe(log.filter((entry) => entry === "restore").length);
    renderer.draw(target, { width: 0, height: 844, time: 2 });
    expect(log.filter((entry) => entry.startsWith("draw")).length).toBe(2);
    renderer.dispose();
    expect(created.every((canvas) => canvas.width === 0 && canvas.height === 0)).toBe(true);
  });
});
