import { describe, expect, it, vi } from "vitest";
import { buildRitualAura, buildSynastryAura, buildTrackAura, type AuraTrackInput } from "../aura";
import { CARD, CARD_SAFE, cardTexts, COLOPHON, FACES, CROWN, FOOT, layoutFront, loadCardFonts, measure, sheetOf, VIDEO_SECONDS, type CardFace } from "../cardLayout";
import { actAt, backFieldOf, createCardRenderer, exposureAt, flipAt, letterForm, loopTime, quietOf, sheenOf, strokeForm, toDuotone, turnAt, turnEase, variantOf, type CardInput } from "../cardRender";
import { GRAIN_PEAK, paintAura, paintGrain, prepareAura, STILL_TIME, type PreparedAura } from "../auraRender";
import { driftGround, GROUND_REACH, groundOf, openEdge } from "../cardGround";
import { contrastRatio, hexToOklab, hexToRgb, oklabToHex, rgbToHex } from "../color";
import { versoOf } from "../engraving";
import { paletteFromPixels } from "../palette";
import { plateOf } from "../plate";

interface Call {
  name: string;
  args: unknown[];
  font: string;
  fill: string;
  blend: string;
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
            calls.push({ name, args, font: String(state.font), fill: String(state.fillStyle), blend: String(state.globalCompositeOperation ?? "source-over") });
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

const SHEET = sheetOf(CARD.width);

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
    const margin = (inside: number) => (SHEET.y + (inside * SHEET.tall) / CARD.height) / CARD.height;
    expect(margin(CROWN)).toBeGreaterThan(0.125);
    expect(margin(CROWN)).toBeLessThan(0.145);
    expect(margin(CARD.height - FOOT)).toBeGreaterThan(0.125);
    expect(margin(CARD.height - FOOT)).toBeLessThan(0.145);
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
      const slices = calls.filter(({ name, args }) => name === "drawImage" && args.length === 9 && args[4] === SHEET.tall);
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

  it("gira a carta sobre o gradiente externo, sem bloco liso nem quadro vazado", () => {
    const { calls, canvases, renderer, target } = setup(CASES[4][1]);
    renderer.drawScene(target, 0.1);
    const ground = canvases.find(({ width, height }) => width === CARD.width && height === CARD.height)!;
    const turning = Array.from({ length: 282 }, (_, i) => i / 282).filter((progress) => turnAt(progress).angle);
    let repainted = 0;
    for (const progress of turning) {
      calls.length = 0;
      renderer.drawScene(target, progress);
      expect(calls.some(({ name }) => name === "clearRect")).toBe(false);
      const behind = calls.findIndex(({ name, args }) => name === "drawImage" && args[0] === ground && args[1] === 0 && args[2] === 0);
      const leaf = calls.findIndex(({ name, args }) => name === "drawImage" && args.length === 9);
      expect(behind).toBeGreaterThanOrEqual(0);
      expect(leaf).toBeGreaterThan(behind);
      if (calls.some(({ name, args }) => name === "drawImage" && args.length === 5 && Math.abs((args[3] as number) - CARD.width * GROUND_REACH) < 1)) repainted++;
      const blocks = calls.filter(({ name, args, fill }) => name === "fillRect" && args.join() === `0,0,${CARD.width},${CARD.height}` && fill.startsWith("rgba"));
      for (const { fill } of blocks) expect(Number(/, ([\d.e-]+)\)$/.exec(fill)![1])).toBeLessThan(0.02);
    }
    expect(repainted / (turning.length / 30)).toBeGreaterThanOrEqual(12);
  });

  it("guarda a face por alguns quadros durante a virada", () => {
    const { calls, renderer, target } = setup(CASES[4][1]);
    renderer.drawScene(target, 0.37);
    const washes = () => calls.filter(({ name, args }) => name === "drawImage" && args.length === 5 && args[3] === SHEET.wide).length;
    const before = washes();
    renderer.drawScene(target, 0.3701);
    expect(washes()).toBe(before);
    renderer.drawScene(target, 0.42);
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

  it("firma a tinta miúda e abre as bordas escuras sem perder o contraste AA", () => {
    for (const [, { aura }] of CASES) {
      const { field } = aura;
      const quiet = quietOf(field);
      for (const base of [field, backFieldOf(field)]) {
        const edge = oklabToHex(openEdge(prepareAura(base), base).surface);
        for (const color of [edge, ...base.layers.map((layer) => layer.color)]) {
          expect(contrastRatio(field.ink, color)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(quiet, color)).toBeGreaterThanOrEqual(4.5);
        }
      }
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
      const prints = calls.filter(({ name, args }) => name === "drawImage" && (args[0] as HTMLCanvasElement).width === SHEET.wide);
      expect(prints.length).toBeGreaterThan(0);
      for (const { args } of prints) if (args.length === 3 && args[1] === 0) pictures.add(args[0]);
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
      expect(plan.number.size).toBeLessThanOrEqual(731);
      expect(measure(ctx, input.aura.symbols.number, plan.number)).toBeLessThanOrEqual(766);
      expect(plan.title.size).toBeLessThanOrEqual(138);
      expect(plan.reading.size).toBeLessThanOrEqual(53);
      expect(plan.leading / plan.reading.size).toBeGreaterThanOrEqual(1.3);
      expect(plan.rule - plan.end).toBeGreaterThanOrEqual(56);
    }
  });

  it("mantém a gravura na escala do número, com três ou quatro algarismos", () => {
    const ctx = fakeCanvas([]).getContext("2d")!;
    const [, { aura, songs }] = CASES[0];
    for (const number of ["888", "1212"] as const) {
      const plan = layoutFront(ctx, { ...aura, symbols: { ...aura.symbols, number } }, songs.length);
      expect(measure(ctx, number, plan.number)).toBeLessThanOrEqual(CARD.width * 0.71);
      expect(plan.radius / plan.reach).toBeGreaterThan(1.15);
      expect(plan.radius / plan.reach).toBeLessThanOrEqual(1.5);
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
    const lastPrint = () => calls.filter(({ name, args }) => name === "drawImage" && args.length === 3 && args[1] === 0 && (args[0] as HTMLCanvasElement).width === SHEET.wide).at(-1)!.args[0];
    renderer.drawFace(target, "back");
    const backPrint = lastPrint();
    renderer.drawFace(target, "front");
    const frontPrint = lastPrint();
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
      expect([0, 4]).toContain(pictures.length);
      if (pictures.length) {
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

describe("passe-partout de dois gradientes", () => {
  type Lab = [number, number, number];
  const WIDTH = 108;
  const HEIGHT = 192;
  const gap = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  function painted(aura: PreparedAura, width: number, height: number, time: number, signal = null as Parameters<typeof paintAura>[1]["signal"]) {
    const out = new Uint8ClampedArray(width * height * 4);
    paintAura(aura, { width, height, time, signal }, out);
    return (x: number, y: number): Lab => {
      const at = (Math.min(height - 1, Math.max(0, Math.floor(y))) * width + Math.min(width - 1, Math.max(0, Math.floor(x)))) * 4;
      return hexToOklab(rgbToHex({ r: out[at], g: out[at + 1], b: out[at + 2] }));
    };
  }

  function groundAt(base: PreparedAura, progress: number) {
    const { aura, time } = driftGround(base, progress);
    const [wide, tall] = [Math.round(WIDTH * GROUND_REACH), Math.round(HEIGHT * GROUND_REACH)];
    const read = painted(aura, wide, tall, time);
    return (x: number, y: number) => read(x * WIDTH + (wide - WIDTH) / 2, y * HEIGHT + (tall - HEIGHT) / 2);
  }

  const rim = Array.from({ length: 48 }, (_, i) => {
    const along = 0.1 + (0.8 * (i % 12)) / 11;
    return [
      { out: [along, 0.05], within: [along, 0.01] },
      { out: [along, 0.95], within: [along, 0.99] },
      { out: [0.05, along], within: [0.015, along] },
      { out: [0.95, along], within: [0.985, along] },
    ][Math.floor(i / 12)];
  });

  it("enquadra a carta em proporção exata, com margens iguais dos dois lados", () => {
    expect(SHEET).toEqual({ width: 1080, height: 1920, x: 97, y: 172, wide: 886, tall: 1576 });
    for (const width of [540, 720, 1080]) {
      const { x, y, wide, tall, height } = sheetOf(width);
      expect(Math.abs((wide * CARD.height) / CARD.width - tall)).toBeLessThanOrEqual(1);
      expect(x / width).toBeGreaterThan(0.089);
      expect(x / width).toBeLessThanOrEqual(0.1);
      expect(y / height).toBeGreaterThan(0.08);
      expect(y / height).toBeLessThan(0.091);
      expect(x * 2 + wide).toBe(width);
      expect(y * 2 + tall).toBe(height);
    }
  });

  it.each(CASES)("separa carta e fundo só pelo encontro de tons na aura %s", (_name, { aura }) => {
    for (const field of [aura.field, backFieldOf(aura.field)]) {
      const ground = groundAt(groundOf(field), 0);
      const card = painted(openEdge(prepareAura(field), field), 89, 158, STILL_TIME);
      const outside = rim.map(({ out: [x, y] }) => ground(x, y));
      const gaps = rim.map(({ within: [x, y] }, i) => gap(outside[i], card(x * 89, y * 158))).sort((a, b) => a - b);
      expect(Math.max(...outside.flatMap((a) => outside.map((b) => gap(a, b))))).toBeGreaterThan(0.045);
      expect(gaps[Math.floor(gaps.length / 2)]).toBeGreaterThan(0.03);
      expect(gaps.filter((value) => value > 0.015).length / gaps.length).toBeGreaterThan(0.8);
    }
  });

  it("usa a mesma família de cores, com a luz do lado oposto", () => {
    const hueOf = ([, a, b]: Lab) => Math.atan2(b, a);
    for (const [, { aura }] of CASES) {
      const { field } = aura;
      const ground = groundOf(field);
      expect(ground.layers).toHaveLength(field.layers.length);
      const at = field.layers.findIndex(({ role }) => role === "halo");
      const { x, y, color } = field.layers[at];
      const across = ground.layers[at];
      expect((across.x - 0.5) * (x - 0.5) + (across.y - 0.5) * (y - 0.5)).toBeLessThanOrEqual(0);
      const turn = Math.abs(hueOf(across.color as Lab) - hueOf(hexToOklab(color) as Lab));
      if (Math.hypot(across.color[1], across.color[2]) > 0.03) expect(Math.min(turn, Math.PI * 2 - turn)).toBeLessThan(0.2);
      expect(gap(across.color as Lab, hexToOklab(color) as Lab)).toBeLessThan(0.14);
    }
  });

  it("move o fundo em sentido contrário, mais devagar que a carta e sem salto no ciclo", () => {
    for (const [, { aura }] of [CASES[1], CASES[2], CASES[4]]) {
      const ground = groundOf(aura.field);
      const card = openEdge(prepareAura(aura.field), aura.field);
      const { front: seconds } = VIDEO_SECONDS;
      let [outer, inner] = [0, 0];
      const spots = Array.from({ length: 80 }, (_, i) => [((i % 8) + 0.5) / 8, (Math.floor(i / 8) + 0.5) / 10]);
      for (let i = 0; i < 6; i++) {
        const [from, to] = [groundAt(ground, i / 6), groundAt(ground, i / 6 + 1 / 20)];
        const [first, next] = [loopTime(i / 6, seconds), loopTime(i / 6 + 1 / 20, seconds)];
        const [before, after] = [painted(card, 89, 158, first.time, first.signal), painted(card, 89, 158, next.time, next.signal)];
        for (const [x, y] of spots) {
          outer += gap(from(x, y), to(x, y));
          inner += gap(before(x * 89, y * 158), after(x * 89, y * 158));
        }
      }
      expect(outer).toBeGreaterThan(0);
      expect(outer).toBeLessThan(inner * 0.7);
      expect(driftGround(ground, 0.25).time).toBeLessThan(STILL_TIME);
      expect(loopTime(0.25, seconds).time).toBeGreaterThan(STILL_TIME);
      const [start, end] = [driftGround(ground, 0), driftGround(ground, 1)];
      expect(end.time).toBeCloseTo(start.time, 6);
      end.aura.layers.forEach(({ x, y }, i) => {
        expect(x).toBeCloseTo(start.aura.layers[i].x, 6);
        expect(y).toBeCloseTo(start.aura.layers[i].y, 6);
      });
    }
  });

  it("cobre margem, carta e texto com a mesma película, por último", () => {
    for (const paint of [
      (renderer: ReturnType<typeof setup>["renderer"], target: HTMLCanvasElement) => renderer.drawFace(target, "front"),
      (renderer: ReturnType<typeof setup>["renderer"], target: HTMLCanvasElement) => renderer.drawFace(target, "back", 0.3),
      (renderer: ReturnType<typeof setup>["renderer"], target: HTMLCanvasElement) => renderer.drawScene(target, 0.4),
      (renderer: ReturnType<typeof setup>["renderer"], target: HTMLCanvasElement) => renderer.drawScene(target, 0.4, { mode: "front" }),
      (renderer: ReturnType<typeof setup>["renderer"], target: HTMLCanvasElement) => renderer.drawTurn(target, "back", 0.4, 0.2),
    ]) {
      const { calls, renderer, target } = setup(CASES[0][1]);
      paint(renderer, target);
      const pictures = calls.filter(({ name }) => name === "drawImage");
      const [film, x, y] = pictures.at(-1)!.args as [HTMLCanvasElement, number, number];
      expect(film.width).toBeGreaterThan(CARD.width);
      expect(x).toBeLessThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(0);
      expect(x + film.width).toBeGreaterThanOrEqual(CARD.width);
      expect(y + film.height).toBeGreaterThanOrEqual(CARD.height);
    }
  });

  it("só recompõe o quadro quando algo mudou, e nunca confunde dois quadros", () => {
    const { calls, renderer, target } = setup(CASES[0][1]);
    const drawn = (paint: () => void) => {
      calls.length = 0;
      paint();
      return calls.filter(({ name }) => name === "drawImage").length;
    };
    const other = fakeCanvas(calls);
    other.width = target.width;
    other.height = target.height;
    expect(drawn(() => renderer.drawFace(target, "front"))).toBeGreaterThan(2);
    expect(drawn(() => renderer.drawFace(target, "front"))).toBe(0);
    expect(drawn(() => renderer.drawFace(other, "front"))).toBe(3);
    expect(drawn(() => renderer.drawFace(target, "front"))).toBe(3);
    expect(drawn(() => renderer.drawFace(target, "back"))).toBeGreaterThan(3);
  });

  it("monta PNG e vídeo na mesma ordem: fundo, carta e película", () => {
    const { calls, renderer, target } = setup(CASES[3][1]);
    const orderOf = (paint: () => void) => {
      calls.length = 0;
      paint();
      return calls
        .filter(({ name, args }) => name === "drawImage" && args.length === 3)
        .slice(-3)
        .map(({ args }) => [(args[0] as HTMLCanvasElement).width, args[1], args[2]].slice(0, (args[0] as HTMLCanvasElement).width > CARD.width ? 1 : 3).join());
    };
    const still = orderOf(() => renderer.drawFace(target, "front"));
    expect(still[0]).toBe(`${CARD.width},0,0`);
    expect(still[1]).toBe(`${SHEET.wide},${SHEET.x},${SHEET.y}`);
    expect(orderOf(() => renderer.drawFace(target, "front", 0.4))).toEqual(still);
    expect(orderOf(() => renderer.drawScene(target, 0.6))).toEqual(still);
    expect(orderOf(() => renderer.drawScene(target, 0.6, { mode: "front" }))).toEqual(still);
  });

  it("vira a prévia da imagem de um lado ao outro em um só giro", () => {
    expect(flipAt("back", 0)).toEqual({ face: "front", angle: 0, share: 1 });
    expect(flipAt("back", 1)).toEqual({ face: "back", angle: 0, share: 0 });
    expect(flipAt("front", 0)).toEqual({ face: "back", angle: 0, share: 0 });
    expect(flipAt("front", 1)).toEqual({ face: "front", angle: 0, share: 1 });
    const steps = Array.from({ length: 201 }, (_, i) => flipAt("back", i / 200));
    expect(steps.every(({ angle }) => Math.abs(angle) <= Math.PI / 2 + 0.01)).toBe(true);
    expect(steps.filter(({ face }, i) => i && face !== steps[i - 1].face)).toHaveLength(1);
  });
});

describe("prévia sem fundo externo", () => {
  const WIDTH = 720;
  const HEIGHT = 1280;
  type Drawer = ReturnType<typeof setup>["renderer"];
  const VIEWS: [string, (renderer: Drawer, target: HTMLCanvasElement, framed: boolean) => void][] = [
    ["frente parada", (renderer, target, framed) => renderer.drawFace(target, "front", null, { framed })],
    ["verso em movimento", (renderer, target, framed) => renderer.drawFace(target, "back", 0.3, { framed })],
    ["virada da imagem", (renderer, target, framed) => renderer.drawTurn(target, "back", 0.4, 0.2, { framed })],
    ["vídeo só da frente", (renderer, target, framed) => renderer.drawScene(target, 0.4, { mode: "front", framed })],
    ["vídeo com verso", (renderer, target, framed) => renderer.drawScene(target, 0.6, { framed })],
    ["virada do vídeo", (renderer, target, framed) => renderer.drawScene(target, 0.41, { framed })],
  ];

  function view(paint: (typeof VIEWS)[number][1], framed: boolean, input = CASES[4][1]) {
    const { calls: inside, renderer } = setup(input);
    const calls: Call[] = [];
    const target = fakeCanvas(calls);
    target.width = WIDTH;
    target.height = HEIGHT;
    paint(renderer, target, framed);
    return { calls, inside, renderer, target };
  }

  const isGround = ({ name, args }: Call) => name === "drawImage" && args.length === 3 && (args[0] as HTMLCanvasElement).width === WIDTH;
  const isGroundWash = ({ name, args }: Call) => name === "drawImage" && args.length === 5 && Math.abs((args[3] as number) - WIDTH * GROUND_REACH) < 1;

  it.each(VIEWS)("deixa transparente tudo em volta da carta: %s", (_name, paint) => {
    const { calls, inside } = view(paint, false);
    const drawn = calls.filter(({ name }) => ["clearRect", "drawImage", "fillRect", "fill"].includes(name));
    expect(drawn[0]).toMatchObject({ name: "clearRect", args: [0, 0, WIDTH, HEIGHT] });
    expect(calls.some(isGround)).toBe(false);
    expect(inside.some(isGroundWash)).toBe(false);
    const { x, y, wide, tall } = sheetOf(WIDTH, false);
    const leaves = drawn.filter(({ name, args }) => name === "drawImage" && (args[0] as HTMLCanvasElement).width === wide);
    expect(leaves.length).toBeGreaterThan(0);
    for (const { args } of leaves) if (args.length === 3) expect(args.slice(1)).toEqual([x, y]);
    const over = drawn.slice(1).filter((call) => !leaves.includes(call));
    expect(over.length).toBeGreaterThan(0);
    expect(over.every(({ blend }) => blend === "source-atop")).toBe(true);
    expect(leaves.every(({ blend }) => blend === "source-over")).toBe(true);
    expect(tall / wide).toBeCloseTo(CARD.height / CARD.width, 2);
  });

  it.each(VIEWS)("mantém o segundo gradiente no arquivo: %s", (_name, paint) => {
    const { calls, inside } = view(paint, true);
    const drawn = calls.filter(({ name }) => ["clearRect", "drawImage", "fillRect", "fill"].includes(name));
    expect(isGround(drawn[0])).toBe(true);
    expect(drawn[0].args.slice(1)).toEqual([0, 0]);
    expect(inside.some(isGroundWash)).toBe(true);
    expect(drawn.some(({ name, blend }) => name === "clearRect" || blend !== "source-over")).toBe(false);
  });

  it("exporta com o fundo externo mesmo sem a opção explícita", () => {
    const { calls } = view((renderer, target) => renderer.drawFace(target, "front"), true);
    expect(calls.some(isGround)).toBe(true);
  });

  it("alterna entre prévia e arquivo no mesmo quadro sem sobra de um no outro", () => {
    const { calls, renderer, target } = view((drawer, canvas) => drawer.drawFace(canvas, "front", null, { framed: false }), false);
    calls.length = 0;
    renderer.drawFace(target, "front", null, { framed: false });
    expect(calls.some(({ name }) => name === "clearRect" || name === "drawImage" || name === "fillRect")).toBe(false);
    renderer.drawFace(target, "front", null, { framed: true });
    expect(calls.some(isGround)).toBe(true);
    calls.length = 0;
    renderer.drawFace(target, "front", null, { framed: false });
    expect(calls.find(({ name }) => name === "clearRect" || name === "drawImage")!.name).toBe("clearRect");
    expect(calls.some(isGround)).toBe(false);
  });

  it("reserva folga suficiente para a carta girar sem cortar os cantos", () => {
    const { calls, renderer, target } = view((drawer, canvas) => drawer.drawFace(canvas, "front", null, { framed: false }), false);
    calls.length = 0;
    for (let i = 1; i < 120; i++) renderer.drawTurn(target, "back", i / 120, 0.2, { framed: false });
    const slices = calls.filter(({ name, args }) => name === "drawImage" && args.length === 9).map(({ args }) => args.slice(5) as number[]);
    expect(slices.length).toBeGreaterThan(1000);
    expect(Math.min(...slices.map(([x]) => x))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...slices.map(([x, , width]) => x + width))).toBeLessThanOrEqual(WIDTH);
    expect(Math.min(...slices.map(([, y]) => y))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...slices.map(([, y, , height]) => y + height))).toBeLessThanOrEqual(HEIGHT);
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
