import { describe, expect, it, vi } from "vitest";
import { buildRitualAura, buildSynastryAura, buildTrackAura, type AuraTrackInput } from "../aura";
import { CARD, CARD_SAFE, cardTexts, createCardRenderer, layoutCard, loadCardFonts, loopTime, toDuotone, type CardInput } from "../cardRender";
import { hexToRgb } from "../color";
import { paletteFromPixels } from "../palette";

interface Call {
  name: string;
  args: unknown[];
  font: string;
}

function fakeCanvas(calls: Call[]): HTMLCanvasElement {
  const gradient = { addColorStop: () => undefined };
  const state: Record<string, unknown> = { font: "", fillStyle: "", globalAlpha: 1 };
  const known: Record<string, (...args: never[]) => unknown> = {
    measureText: (text: string) => {
      const size = Number(/([\d.]+)px/.exec(String(state.font))?.[1] ?? 0);
      return { width: [...text].length * size * 0.38, actualBoundingBoxAscent: size * 0.62, actualBoundingBoxDescent: size * 0.01 };
    },
    createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => ({}),
  };
  const context = new Proxy(state, {
    get: (target, name: string) =>
      name in target
        ? target[name]
        : (...args: never[]) => {
            calls.push({ name, args, font: String(state.font) });
            return known[name]?.(...args);
          },
  });
  return { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement;
}

const solid = (hex: string) => {
  const { r, g, b } = hexToRgb(hex);
  return paletteFromPixels(Array.from({ length: 80 }, () => [r, g, b, 255]).flat());
};
const track = (id: string, hex: string, title = `Canção nº ${id}`): AuraTrackInput => ({ song: { id, title, artist: "Lô Borges" }, duration: 200, sound: null, palette: solid(hex) });
const cover = { width: 2, height: 2, data: new Uint8ClampedArray(16).fill(128) } as unknown as ImageData;

const inputOf = (tracks: AuraTrackInput[], withCovers = true): CardInput => ({
  aura: tracks.length === 1 ? buildTrackAura(tracks[0]) : tracks.length === 2 ? buildSynastryAura([tracks[0], tracks[1]]) : buildRitualAura([tracks[0], tracks[1], tracks[2]]),
  songs: tracks.map(({ song }) => song),
  covers: tracks.map(() => (withCovers ? cover : null)),
});

const CASES: [string, CardInput][] = [
  ["escura de uma música", inputOf([track("11", "#143c8c")])],
  ["clara de uma música", inputOf([track("12", "#ffd23f")])],
  ["escura de ritual", inputOf([track("11", "#143c8c"), track("13", "#40102a"), track("14", "#0b2a1c")])],
  ["clara de ritual", inputOf([track("12", "#ffd23f"), track("15", "#f7a8b8"), track("16", "#fdf0d0")])],
  ["escura de sinastria", inputOf([track("11", "#143c8c"), track("13", "#40102a")])],
  ["clara de sinastria", inputOf([track("12", "#ffd23f"), track("15", "#f7a8b8")])],
  ["de sinastria sem capas", inputOf([track("12", "#ffd23f"), track("11", "#143c8c")], false)],
  ["sem nenhuma capa", inputOf([track("11", "#143c8c"), track("12", "#ffd23f"), track("13", "#40102a")], false)],
  ["com títulos longos", inputOf([track("11", "#143c8c", "Has It Leaked (A Very Long Live Session Title at Paris La Défense Arena)")])],
];

function drawn(input: CardInput, progress: number | null = null) {
  const calls: Call[] = [];
  const canvases: HTMLCanvasElement[] = [];
  const createCanvas = () => {
    const canvas = fakeCanvas(calls);
    canvases.push(canvas);
    return canvas;
  };
  const renderer = createCardRenderer(input, { createCanvas, createPath: () => ({}) as Path2D });
  const target = fakeCanvas(calls);
  target.width = CARD.width;
  target.height = CARD.height;
  renderer.draw(target, progress);
  return { calls, canvases, renderer, target };
}

describe("card para story", () => {
  it.each(CASES)("desenha a aura %s dentro das margens seguras", (_name, input) => {
    const { calls } = drawn(input);
    const written = calls.filter(({ name }) => name === "fillText");
    const text = written.map(({ args }) => args[0]).join("");
    expect(text).toContain(input.aura.symbols.number);
    for (const word of input.aura.symbols.archetype.split(" ")) expect(text).toContain(word);
    expect(text).toContain(["AURA · LEITURA", "SINASTRIA · ENCONTRO", "RITUAL · TRÍADE"][input.songs.length - 1]);
    if (input.songs.length > 1) for (const i of input.songs.keys()) expect(text).toContain(`0${i + 1}Canção nº`);
    expect(text.endsWith("aura") || text.includes("aura")).toBe(true);
    for (const { args, font } of written) {
      const [, x, y] = args as [string, number, number];
      expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
      expect(y).toBeGreaterThan(CARD_SAFE.top);
      expect(y).toBeLessThan(CARD.height - CARD_SAFE.bottom);
      expect(x).toBeGreaterThanOrEqual(60);
      expect(x).toBeLessThanOrEqual(CARD.width - 60);
      expect(font).toContain('"Libre Caslon Condensed"');
    }
  });

  it("não deixa o texto encostar no rodapé, nem no pior caso", () => {
    const ctx = fakeCanvas([]).getContext("2d")!;
    const { aura } = inputOf([track("11", "#143c8c")]);
    const extreme = { ...aura, symbols: { number: "1212" as const, archetype: "Constelação de Terra Vermelha", reading: "Graves e agudos dormem na mesma cama, com sol entre as folhas. Há um fio aceso entre o que você pensa e o que vem." } };
    const plan = layoutCard(ctx, extreme);
    expect(plan.end).toBeLessThanOrEqual(1432 - 50);
    expect(plan.titleTop).toBeGreaterThan(plan.middle + plan.reach + 100);
  });

  it("reaproveita a mesma camada de texto entre quadros e a refaz em outro tamanho", () => {
    const { calls, renderer, target } = drawn(CASES[0][1], 0);
    const first = calls.filter(({ name }) => name === "fillText").length;
    renderer.draw(target, 0.4);
    expect(calls.filter(({ name }) => name === "fillText")).toHaveLength(first);
    target.width = 540;
    target.height = 960;
    renderer.draw(target, 0.5);
    expect(calls.filter(({ name }) => name === "fillText")).toHaveLength(first * 2);
  });

  it("zera todos os canvases ao encerrar", () => {
    const { canvases, renderer } = drawn(CASES[2][1]);
    expect(canvases.length).toBeGreaterThan(5);
    renderer.dispose();
    expect(canvases.every(({ width, height }) => width === 0 && height === 0)).toBe(true);
  });

  it("fecha o ciclo do vídeo sem salto", () => {
    const start = loopTime(0);
    const end = loopTime(1);
    expect(end.time).toBeCloseTo(start.time, 6);
    expect(end.sway).toBeCloseTo(0, 6);
    expect(loopTime(0.5).time).toBeGreaterThan(start.time + 5);
    for (let i = 0; i < 180; i++) expect(Math.abs(loopTime((i + 1) / 180).time - loopTime(i / 180).time)).toBeLessThan(0.2);
  });

  it("aplica o duotone entre a sombra e a luz da aura", () => {
    const out = new Uint8ClampedArray(8);
    toDuotone([0, 0, 0, 255, 255, 255, 255, 255], "#123456", "#e0f0ff", out);
    expect([...out.slice(0, 4)]).toEqual([18, 52, 86, 255]);
    expect(out[4]).toBeGreaterThan(220);
    expect(out[6]).toBe(255);
  });
});

describe("fontes do card", () => {
  const input = CASES[0][1];

  it("carrega os três estilos com o texto real, incluindo acentos e algarismos", async () => {
    const load = vi.fn(async () => [{}]);
    await expect(loadCardFonts(input, { load })).resolves.toBe(true);
    const requests = load.mock.calls as unknown as [string, string][];
    expect(requests.map(([font]) => font.split(" 100px")[0])).toEqual(["normal 400", "normal 500", "italic 400"]);
    expect(requests[0][1]).toContain(input.aura.symbols.number);
    expect(requests[0][1]).toContain("Canção nº 11");
    expect(requests[1][1]).toContain("AURA · LEITURA");
    expect(requests[2][1]).toContain(input.aura.symbols.reading);
    expect(requests[2][1]).toContain("Lô Borges");
    expect(cardTexts(input).medium).toBe(cardTexts(input).medium.toUpperCase());
  });

  it("recusa o desenho quando a fonte falha, falta ou demora", async () => {
    await expect(loadCardFonts(input, { load: async () => [] })).resolves.toBe(false);
    await expect(loadCardFonts(input, { load: () => Promise.reject(new Error("rede")) })).resolves.toBe(false);
    await expect(loadCardFonts(input, { load: () => new Promise(() => undefined) }, 10)).resolves.toBe(false);
  });
});
