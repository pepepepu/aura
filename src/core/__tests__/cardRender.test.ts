import { describe, expect, it, vi } from "vitest";
import { buildRitualAura, buildSynastryAura, buildTrackAura, type AuraTrackInput } from "../aura";
import { CARD, CARD_SAFE, cardTexts, COLOPHON, FACES, CROWN, FOOT, layoutFront, loadCardFonts, measure, VIDEO_SECONDS, type CardFace } from "../cardLayout";
import { actAt, backFieldOf, createCardRenderer, exposureAt, letterForm, loopTime, sheenOf, strokeForm, toDuotone, turnAt, turnEase, variantOf, type CardInput } from "../cardRender";
import { GRAIN_PEAK, paintGrain } from "../auraRender";
import { contrastRatio, hexToRgb, rgbToHex } from "../color";
import { versoOf } from "../engraving";
import { paletteFromPixels } from "../palette";
import { plateOf } from "../plate";

interface Call {
  name: string;
  args: unknown[];
  font: string;
  fill: string;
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
            calls.push({ name, args, font: String(state.font), fill: String(state.fillStyle) });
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

function setup(input: CardInput, width: number = CARD.width) {
  const calls: Call[] = [];
  const canvases: HTMLCanvasElement[] = [];
  const createCanvas = () => {
    const canvas = fakeCanvas(calls);
    canvases.push(canvas);
    return canvas;
  };
  const renderer = createCardRenderer(input, { createCanvas, createPath: () => ({}) as Path2D, measurePath: () => 100 });
  const target = fakeCanvas(calls);
  target.width = width;
  target.height = (width * CARD.height) / CARD.width;
  return { calls, canvases, renderer, target };
}

const writtenIn = (calls: Call[]) => calls.filter(({ name }) => name === "fillText");
const joined = (calls: Call[]) => writtenIn(calls).map(({ args }) => args[0]).join("").replaceAll(" ", "");
const packed = (text: string) => text.replaceAll(" ", "");

function textOf(input: CardInput, face: CardFace): string {
  const { calls, renderer, target } = setup(input);
  renderer.drawFace(target, face);
  const all = joined(calls);
  const end = all.indexOf(COLOPHON) + COLOPHON.length;
  return face === "front" ? all.slice(0, end) : all.slice(end);
}

describe("cartão de duas faces", () => {
  it.each(CASES)("desenha a aura %s dentro das margens seguras", (_name, input) => {
    for (const face of FACES) {
      const { calls, renderer, target } = setup(input);
      renderer.drawFace(target, face);
      for (const { args, font } of writtenIn(calls)) {
        const [, x, y] = args as [string, number, number];
        expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
        expect(font).toContain('"Libre Caslon Condensed"');
        if (y < 0) continue;
        expect(y).toBeGreaterThan(CARD_SAFE.top);
        expect(y).toBeLessThan(CARD.height - CARD_SAFE.bottom);
        expect(x).toBeGreaterThanOrEqual(60);
        expect(x).toBeLessThanOrEqual(CARD.width - 60);
      }
    }
  });

  it.each(CASES)("separa o que é da frente e do verso na aura %s", (_name, input) => {
    const front = textOf(input, "front");
    const { number, archetype, reading } = input.aura.symbols;
    expect(front.startsWith(number)).toBe(true);
    expect(front).not.toMatch(/LEITURA|ENCONTRO|TRÍADE|CAMPO|LÂMINA|MEIA-LUZ/i);
    expect(front).toContain(number);
    expect(front).toContain(packed(archetype));
    for (const sentence of reading.split(".")) expect(front).toContain(packed(sentence));
    expect(front.match(/LôBorges/g)).toHaveLength(input.songs.length);
    if (input.songs.length > 1) for (const i of input.songs.keys()) expect(front).toContain(`0${i + 1}Canção`);
    expect(front.endsWith(`aura${COLOPHON}`)).toBe(true);
    expect(textOf(input, "back")).toMatch(/^(aura([IVX]+)\2)\1+$/);
  });

  it("distribui a frente de ponta a ponta sem encostar nos filetes", () => {
    const ctx = fakeCanvas([]).getContext("2d")!;
    const { aura } = inputOf([track("11", "#143c8c")]);
    const extreme = { ...aura, symbols: { number: "1212" as const, archetype: "Constelação de Terra Vermelha", reading: "Graves e agudos dormem na mesma cama, com sol entre as folhas. Há um fio aceso entre o que você pensa e o que vem." } };
    expect(CROWN / CARD.height).toBeLessThan(0.08);
    expect(1 - FOOT / CARD.height).toBeGreaterThanOrEqual(0.07);
    expect(1 - FOOT / CARD.height).toBeLessThanOrEqual(0.08);
    for (const subject of [aura, extreme]) {
      for (const songs of [1, 2, 3]) {
        const plan = layoutFront(ctx, subject, songs);
        expect(plan.middle - plan.reach).toBeGreaterThan(CROWN + 30);
        expect(plan.titleTop).toBeGreaterThan(plan.middle + plan.reach + 80);
        expect(plan.readingTop).toBeGreaterThan(plan.titleTop + plan.titleLines.length * plan.title.size);
        expect(plan.end).toBeLessThanOrEqual(plan.rule - 55);
        expect(plan.rule + 34 + plan.row * songs).toBeLessThan(FOOT - 55);
        expect(plan.reading.size).toBeGreaterThanOrEqual(36);
      }
    }
  });

  it("varia a gravura do verso entre um, dois e três corpos, sempre espelhada", () => {
    const drawings = [CASES[0], CASES[4], CASES[2]].map(([, { aura }]) => versoOf(plateOf(aura)));
    expect(new Set(drawings.map((strokes) => strokes.length)).size).toBe(3);
    for (const strokes of drawings) {
      const stars = strokes.filter(({ star }) => star).map(({ x = 0, y = 0 }) => `${x}:${y}`);
      for (const { star, x = 0, y = 0 } of strokes) if (star) for (const mirror of [`${0 - x || 0}:${y}`, `${x}:${0 - y || 0}`]) expect(stars).toContain(mirror);
      for (const { x = 0, y = 0 } of strokes) {
        expect(Math.abs(x)).toBeLessThan(CARD.width / 2);
        expect(Math.abs(y)).toBeLessThan(CARD.height / 2);
      }
    }
  });

  it("recolhe a luz do verso com as mesmas cores e o mesmo contraste", () => {
    for (const [, { aura }] of CASES) {
      const back = backFieldOf(aura.field);
      const colorsOf = (layers: { color: string }[]) => new Set(layers.map(({ color }) => color));
      for (const color of colorsOf(back.layers)) expect(colorsOf(aura.field.layers)).toContain(color);
      const core = back.layers.find(({ role }) => role === "core")!;
      expect(core.color).not.toBe(aura.field.layers.find(({ role }) => role === "core")!.color);
      expect([core.x, core.y]).toEqual([0.5, 0.5]);
      for (const { color } of back.layers) {
        expect(contrastRatio(back.ink, color)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(back.inkSoft, color)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("reaproveita as camadas impressas entre quadros e as refaz em outro tamanho", () => {
    const { calls, renderer, target } = setup(CASES[0][1]);
    renderer.drawFace(target, "front", 0);
    const first = writtenIn(calls).length;
    renderer.drawFace(target, "back", 0.4);
    renderer.drawFace(target, "front", 0.5);
    expect(writtenIn(calls)).toHaveLength(first);
    target.width = 540;
    target.height = 960;
    renderer.drawFace(target, "front", 0.5);
    expect(writtenIn(calls)).toHaveLength(first * 2);
  });

  it("zera todos os canvases ao encerrar", () => {
    const { canvases, renderer, target } = setup(CASES[2][1]);
    renderer.drawScene(target, 0.34);
    expect(canvases.length).toBeGreaterThan(8);
    renderer.dispose();
    expect(canvases.every(({ width, height }) => width === 0 && height === 0)).toBe(true);
  });
});

describe("virada do cartão", () => {
  it.each(CASES)("desenha coreografia, virada e frente da aura %s", (_name, input) => {
    const { calls, renderer, target } = setup(input);
    for (const progress of [0, 0.15, 0.34, 0.38, 0.42, 0.6, 0.93, 0.97, 1]) {
      calls.length = 0;
      renderer.drawScene(target, progress);
      const slices = calls.filter(({ name, args }) => name === "drawImage" && args.length === 9 && args[4] === CARD.height);
      expect(slices.length > 0).toBe(turnAt(progress).angle !== 0);
      for (const { args } of slices) expect(args.slice(1).every((value) => Number.isFinite(value))).toBe(true);
    }
  });

  it("abre no verso, revela a frente com tempo de leitura e fecha o ciclo no verso", () => {
    const steps = Array.from({ length: 1701 }, (_, i) => turnAt(i / 1700));
    const seconds = (face: CardFace) => (steps.filter((step) => step.face === face && step.angle === 0).length / 1700) * CARD.seconds;
    expect(CARD.seconds).toBeGreaterThanOrEqual(8.5);
    expect(CARD.seconds).toBeLessThanOrEqual(9.5);
    expect(steps[0]).toEqual({ face: "back", angle: 0, share: 0 });
    expect(steps[1700]).toEqual({ face: "back", angle: 0, share: 0 });
    expect(seconds("back")).toBeGreaterThan(3.2);
    expect(seconds("front")).toBeGreaterThanOrEqual(4);
    expect(seconds("front")).toBeLessThanOrEqual(4.6);
    expect(steps.every(({ angle }) => Math.abs(angle) <= Math.PI / 2 + 0.01)).toBe(true);
    let changes = 0;
    steps.forEach(({ face, angle }, i) => {
      const before = steps[i - 1];
      if (!before || before.face === face) return;
      changes++;
      expect(Math.abs(before.angle)).toBeGreaterThan(1.4);
      expect(Math.abs(angle)).toBeGreaterThan(1.4);
    });
    expect(changes).toBe(2);
  });

  it("recua de leve antes de virar e nunca passa do ponto", () => {
    expect(turnEase(0)).toBeCloseTo(0, 10);
    expect(turnEase(1)).toBe(1);
    expect(turnEase(0.1)).toBeLessThan(0);
    const values = Array.from({ length: 101 }, (_, i) => turnEase(i / 100));
    expect(Math.max(...values)).toBe(1);
    expect(Math.min(...values)).toBeGreaterThan(-0.03);
  });

  it("escurece ao sair da luz e clareia ao voltar", () => {
    expect(sheenOf(1.2)).toMatchObject({ color: "0, 0, 0" });
    expect(sheenOf(1.2).amount).toBeGreaterThan(sheenOf(0.4).amount);
    expect(sheenOf(-0.8)).toMatchObject({ color: "255, 255, 255" });
    expect(sheenOf(-0.8).amount).toBeGreaterThan(0.05);
    expect(sheenOf(-Math.PI / 2).amount).toBeCloseTo(0, 6);
  });

  it("faz a coreografia em cadência manual dentro do verso e recomeça de onde abriu", () => {
    const acts = Array.from({ length: 2551 }, (_, i) => actAt(i / 2551));
    const opening = acts.slice(0, 678);
    const drawings = new Set(opening.map(({ stop }) => stop.index)).size / 2.5;
    expect(drawings).toBeGreaterThanOrEqual(10);
    expect(drawings).toBeLessThanOrEqual(12);
    expect(acts[0].gather).toBe(0);
    expect(opening.every(({ gather }, i) => !i || gather >= opening[i - 1].gather)).toBe(true);
    expect(actAt(2.6 / CARD.seconds).gather).toBe(1);
    expect(acts.at(-1)!.gather).toBe(0);
  });

  it("nunca pinta um bloco liso atrás da carta e deixa a prévia vazada", () => {
    const { calls, renderer, target } = setup(CASES[4][1]);
    renderer.drawScene(target, 0.1);
    calls.length = 0;
    renderer.drawScene(target, 0.38);
    expect(calls.some(({ name }) => name === "clearRect")).toBe(false);
    const blocks = calls.filter(({ name, args }) => name === "fillRect" && args.join() === `0,0,${CARD.width},${CARD.height}`);
    for (const { fill } of blocks) expect(Number(/, ([\d.e-]+)\)$/.exec(fill)![1])).toBeLessThan(0.02);
    expect(calls.some(({ name, args }) => name === "drawImage" && args.length === 5 && args[3] === CARD.width && args[4] === CARD.height)).toBe(true);
    calls.length = 0;
    renderer.drawScene(target, 0.38, { open: true });
    expect(calls.filter(({ name }) => name === "clearRect")).toHaveLength(1);
  });

  it("guarda a face por alguns quadros durante a virada", () => {
    const { calls, renderer, target } = setup(CASES[4][1]);
    renderer.drawScene(target, 0.37, { open: true });
    const washes = () => calls.filter(({ name }) => name === "putImageData").length;
    const before = washes();
    renderer.drawScene(target, 0.3701, { open: true });
    expect(washes()).toBe(before);
    renderer.drawScene(target, 0.42, { open: true });
    expect(washes()).toBeGreaterThan(before);
  });

  it("termina de escrever aura e a gravura bem antes de a carta virar", () => {
    const turning = Array.from({ length: 940 }, (_, i) => i / 940).find((progress) => turnAt(progress).angle !== 0)!;
    const formed = Array.from({ length: 940 }, (_, i) => i / 940).find((progress) => actAt(progress).form === 1)!;
    expect((turning - formed) * CARD.seconds).toBeGreaterThan(0.5);
    for (const letter of [0, 1, 2, 3]) {
      expect(letterForm(0, letter)).toBe(0);
      expect(letterForm(actAt(turning).form, letter)).toBe(1);
    }
    for (let order = 0; order < 40; order++) {
      expect(strokeForm(0, order, 40)).toBe(0);
      expect(strokeForm(1, order, 40)).toBeCloseTo(1, 10);
    }
    expect(letterForm(0.6, 0)).toBeGreaterThan(letterForm(0.6, 2));
  });

  it("desenha o nome aos poucos no verso e o entrega inteiro", () => {
    const { calls, renderer, target } = setup(CASES[4][1]);
    renderer.drawScene(target, 0);
    const lettersAt = (seconds: number) => {
      calls.length = 0;
      renderer.drawScene(target, seconds / CARD.seconds);
      return { inked: writtenIn(calls).map(({ args }) => args[0]).filter((letter) => /[aur]/.test(String(letter))).join(""), traced: calls.filter(({ name }) => name === "strokeText").length };
    };
    expect(lettersAt(0.3)).toEqual({ inked: "", traced: 0 });
    const middle = lettersAt(1.6);
    expect(middle.inked.length).toBeGreaterThan(0);
    expect(middle.inked.length).toBeLessThan(4);
    expect(middle.traced).toBeGreaterThan(0);
    expect(lettersAt(2.45).inked).toBe("aura");
  });

  it("mantém a frente em stop-motion enquanto ela está aberta", () => {
    const { calls, renderer, target } = setup(CASES[0][1]);
    renderer.drawScene(target, 4.4 / CARD.seconds);
    const drawings = Array.from({ length: 120 }, (_, i) => {
      calls.length = 0;
      renderer.drawScene(target, (4.4 + i / 30) / CARD.seconds);
      return calls.some(({ name }) => name === "putImageData");
    }).filter(Boolean).length;
    expect(drawings / 4).toBeGreaterThanOrEqual(9.5);
    expect(drawings / 4).toBeLessThanOrEqual(12);
    for (let i = 0; i < 48; i++) expect(variantOf(i)).not.toBe(variantOf(i + 1));
    expect(new Set(Array.from({ length: 12 }, (_, i) => variantOf(i))).size).toBe(4);
  });

  it("mantém as letras no mesmo lugar em todas as folhas da frente", () => {
    const { calls, renderer, target } = setup(CASES[0][1]);
    renderer.drawFace(target, "front");
    const { number, archetype } = CASES[0][1].aura.symbols;
    expect(joined(calls).split(packed(archetype))).toHaveLength(2);
    expect(joined(calls).indexOf(number)).toBe(0);
    const firstPrint = calls.findIndex(({ name }) => name === "fillText");
    const lastPrint = calls.map(({ args }) => args[0]).lastIndexOf(COLOPHON.at(-1)!);
    expect(calls.slice(firstPrint, lastPrint).some(({ name }) => name === "rotate")).toBe(false);
  });

  it("morde a tinta com o mesmo grão do fundo, depois de escrever tudo", () => {
    const order: { step: string; target: number }[] = [];
    const canvases: HTMLCanvasElement[] = [];
    const createCanvas = () => {
      const index = canvases.length;
      const canvas = fakeCanvas([]);
      const context = canvas.getContext("2d")!;
      const spied = new Proxy(context, {
        get: (from, name: string) => {
          if (name === "fillText" || name === "fillRect") return () => order.push({ step: `${name}:${from.globalCompositeOperation ?? "source-over"}`, target: index });
          return from[name as keyof CanvasRenderingContext2D];
        },
        set: (from, name: string, value) => Reflect.set(from, name, value),
      });
      const made = { width: 0, height: 0, getContext: () => spied } as unknown as HTMLCanvasElement;
      canvases.push(made);
      return made;
    };
    const renderer = createCardRenderer(CASES[0][1], { createCanvas, createPath: () => ({}) as Path2D, measurePath: () => 100 });
    const target = fakeCanvas([]);
    target.width = CARD.width;
    target.height = CARD.height;
    renderer.drawFace(target, "front");
    const bites = order.map(({ step }, i) => (step === "fillRect:source-atop" ? i : -1)).filter((i) => i >= 0);
    expect(bites.length).toBeGreaterThanOrEqual(8);
    const words = order.map(({ step }, i) => (step.startsWith("fillText") ? i : -1)).filter((i) => i >= 0);
    expect(bites[0]).toBeGreaterThan(words[0]);
    expect(new Set(bites.map((i) => order[i].target)).size).toBe(1);
  });

  it("mantém a tinta com contraste AA mesmo sob o grão mais forte", () => {
    const share = 0.62;
    for (const [, { aura }] of CASES) {
      const { ink, layers, polarity } = aura.field;
      const grain = polarity === "radiant" ? 255 : 0;
      const tile = new Uint8ClampedArray(64 * 64 * 4);
      paintGrain(tile, 64, polarity === "radiant");
      let cover = 0;
      for (let i = 3; i < tile.length; i += 4) cover += tile[i] / 255 / (tile.length / 4);
      const amount = cover * share * GRAIN_PEAK;
      const { r, g, b } = hexToRgb(ink);
      const bitten = rgbToHex({ r: r + (grain - r) * amount, g: g + (grain - g) * amount, b: b + (grain - b) * amount });
      expect(bitten).not.toBe(ink);
      for (const { color } of layers) expect(contrastRatio(bitten, color)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("entrega a frente nítida desde o primeiro quadro da virada, sem camada borrada", () => {
    const { calls, canvases, renderer, target } = setup(CASES[0][1]);
    renderer.drawScene(target, 0);
    const turning = Array.from({ length: 1880 }, (_, i) => i / 1880).filter((progress) => turnAt(progress).face === "front");
    const pictures = new Set<unknown>();
    for (const progress of [turning[0], 4.25 / CARD.seconds, 4.31 / CARD.seconds, 4.6 / CARD.seconds, 6 / CARD.seconds, turning.at(-1)!]) {
      calls.length = 0;
      renderer.drawScene(target, progress);
      const prints = calls.filter(({ name, args }) => name === "drawImage" && args.length === 3 && (args[0] as HTMLCanvasElement).width === CARD.width);
      expect(prints.length).toBeGreaterThan(0);
      for (const { args } of prints) pictures.add(args[0]);
      expect(calls.some(({ name, args }) => name === "drawImage" && args.length === 5 && (args[0] as HTMLCanvasElement).width > 80 && (args[0] as HTMLCanvasElement).width < CARD.width / 2)).toBe(false);
    }
    expect(pictures.size).toBeGreaterThan(1);
    expect(canvases.every((canvas) => !("filter" in canvas.getContext("2d")!) || !canvas.getContext("2d")!.filter)).toBe(true);
  });

  it("respira a exposição entre 1% e 2%, sem piscar", () => {
    const values = Array.from({ length: 283 }, (_, i) => exposureAt(i / 282));
    const peak = Math.max(...values.map(Math.abs));
    expect(peak).toBeGreaterThanOrEqual(0.01);
    expect(peak).toBeLessThanOrEqual(0.02);
    values.slice(1).forEach((value, i) => expect(Math.abs(value - values[i])).toBeLessThan(0.002));
    expect(values[282]).toBeCloseTo(values[0], 10);
  });

  it("dá respiro ao número, ao título e à leitura", () => {
    const ctx = fakeCanvas([]).getContext("2d")!;
    for (const [, input] of CASES) {
      const plan = layoutFront(ctx, input.aura, input.songs.length);
      expect(plan.number.size).toBeLessThanOrEqual(800);
      expect(measure(ctx, input.aura.symbols.number, plan.number)).toBeLessThanOrEqual(837);
      expect(plan.title.size).toBeLessThanOrEqual(128);
      expect(plan.reading.size).toBeLessThanOrEqual(48);
      expect(plan.leading / plan.reading.size).toBeGreaterThanOrEqual(1.3);
      expect(plan.rule - plan.end).toBeGreaterThanOrEqual(56);
    }
  });

  it("fecha o ciclo do vídeo sem salto", () => {
    const start = loopTime(0);
    const end = loopTime(1);
    expect(end.time).toBeCloseTo(start.time, 6);
    expect(end.sway).toBeCloseTo(0, 6);
    expect(loopTime(0.5).time).toBeGreaterThan(start.time + 5);
    for (let i = 0; i < 225; i++) expect(Math.abs(loopTime((i + 1) / 225).time - loopTime(i / 225).time)).toBeLessThan(0.2);
  });

  it("aplica o duotone entre a sombra e a luz da aura", () => {
    const out = new Uint8ClampedArray(8);
    toDuotone([0, 0, 0, 255, 255, 255, 255, 255], "#123456", "#e0f0ff", out);
    expect([...out.slice(0, 4)]).toEqual([18, 52, 86, 255]);
    expect(out[4]).toBeGreaterThan(220);
    expect(out[6]).toBe(255);
  });
});

describe("vídeo só com a frente", () => {
  const { front: seconds } = VIDEO_SECONDS;

  it.each(CASES)("desenha apenas a frente nítida em todo o ciclo da aura %s", (_name, input) => {
    const { calls, canvases, renderer, target } = setup(input);
    renderer.drawFace(target, "back");
    const backPrint = calls.filter(({ name, args }) => name === "drawImage" && args.length === 3).at(-1)!.args[0];
    renderer.drawFace(target, "front");
    const frontPrint = calls.filter(({ name, args }) => name === "drawImage" && args.length === 3).at(-1)!.args[0];
    const at = (canvas: unknown) => canvases.indexOf(canvas as HTMLCanvasElement);
    const sheets = new Set(Array.from({ length: 4 }, (_, i) => canvases[at(frontPrint) + i]));
    expect(sheets.has(backPrint as HTMLCanvasElement)).toBe(false);
    const seen = new Set<unknown>();
    let drawings = 0;
    for (let i = 0; i <= seconds * 30; i++) {
      calls.length = 0;
      renderer.drawScene(target, i / (seconds * 30), { mode: "front" });
      expect(calls.some(({ name }) => ["rotate", "ellipse", "strokeText", "clearRect", "createLinearGradient"].includes(name))).toBe(false);
      const pictures = calls.filter(({ name, args }) => name === "drawImage" && args.length === 3).map(({ args }) => args[0]);
      expect(calls.some(({ name, args }) => name === "drawImage" && args.length === 9)).toBe(false);
      if (pictures.length > 1) {
        drawings++;
        expect(sheets.has(pictures[0] as HTMLCanvasElement)).toBe(true);
        seen.add(pictures[0]);
      }
    }
    expect(seen.size).toBe(4);
    expect(drawings / seconds).toBeGreaterThanOrEqual(9.5);
    expect(drawings / seconds).toBeLessThanOrEqual(12);
  });

  it("fecha o ciclo sem salto na aura nem na exposição", () => {
    expect(seconds).toBeGreaterThanOrEqual(5.5);
    expect(seconds).toBeLessThanOrEqual(6.5);
    expect(VIDEO_SECONDS.flip).toBe(CARD.seconds);
    const [start, end] = [loopTime(0, seconds), loopTime(1, seconds)];
    expect(end.time).toBeCloseTo(start.time, 6);
    expect(end.signal!.bass).toBeCloseTo(start.signal!.bass, 6);
    expect(exposureAt(1, seconds)).toBeCloseTo(exposureAt(0, seconds), 10);
    const pace = (length: number) => Math.max(...Array.from({ length: length * 30 }, (_, i) => Math.abs(loopTime((i + 1) / (length * 30), length).time - loopTime(i / (length * 30), length).time)));
    expect(pace(seconds)).toBeLessThan(pace(CARD.seconds) * 1.05);
  });

  it("zera todos os canvases depois do ciclo", () => {
    const { canvases, renderer, target } = setup(CASES[2][1]);
    renderer.drawScene(target, 0.5, { mode: "front" });
    renderer.dispose();
    expect(canvases.every(({ width, height }) => width === 0 && height === 0)).toBe(true);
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
    expect(requests[1][1]).toMatch(/^[IVX]+ 01 02 03$/);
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
