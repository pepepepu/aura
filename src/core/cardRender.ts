import type { AuraField } from "./aura";
import { createAuraRenderer, GRAIN_TILE, paintFilm, prepareAura, STILL_TIME, type AudioSignal, type PreparedAura } from "./auraRender";
import { CARD, COLOPHON, FACES, fontOf, CROWN, FOOT, INDEX, INNER, layoutFront, MARGIN, MARK, measure, NUMERAL, SEAL, sheetOf, shorten, TITLE_LEADING, VIDEO_SECONDS, write, type CardFace, type CardText, type Face, type FrontLayout, type Sheet, type VideoMode } from "./cardLayout";
import { crossedColors, driftGround, GROUND_REACH, groundOf, openEdge } from "./cardGround";
import { hexToOklab, hexToRgb, oklabToHex, type Oklab } from "./color";
import { ENGRAVING, engravingOf, STAR, VERSO, versoOf, type Stroke } from "./engraving";
import { hashString, seeded } from "./hash";
import { blendAura, etchRing, gatherAt, INTERLUDE_SECONDS, registerAt, ringsAt, stageAura, stopFrame, type StopFrame } from "./interludeRender";
import { plateOf } from "./plate";

export interface CardInput extends CardText {
  covers: readonly (ImageData | null)[];
  hues?: readonly string[];
}

export interface CardTools {
  createCanvas: () => HTMLCanvasElement;
  createPath: (d: string) => Path2D;
  measurePath: (d: string) => number;
}

export interface Framing {
  framed?: boolean;
}

export interface SceneOptions extends Framing {
  mode?: VideoMode;
}

export interface CardRenderer {
  drawFace(canvas: HTMLCanvasElement, face: CardFace, progress?: number | null, options?: Framing): void;
  drawScene(canvas: HTMLCanvasElement, progress: number, options?: SceneOptions): void;
  drawTurn(canvas: HTMLCanvasElement, to: CardFace, amount: number, progress: number, options?: Framing): void;
  dispose(): void;
}

type Context = CanvasRenderingContext2D;

const PIXEL = CARD.width / 390;
const CENTER = CARD.width / 2;
const FILM_OPACITY = 0.085;
const LOOP_SPAN = 8;
const BREATH_SECONDS = 3.1;
const VARIANTS = [0, 1, 2, 3, 1, 0, 3, 2, 0, 2, 1, 3];
const TAU = Math.PI * 2;
const DETAIL = 9_000;
const GROUND_DETAIL = 4_000;
const GROUND_RATE = 15;
const GRAIN_SHEETS = 4;
const GRAIN_RATE = 12;
const LEAF = { dip: 0.08, distance: 3_600, slices: 40 };
const TURN = { out: 3.3, outSeconds: 1, home: 8.5, homeSeconds: 0.9 };
const FILM_PAD = 96;
const FILM_SHIFTS = [
  [0, 0],
  [61, 23],
  [17, 80],
  [90, 47],
];
const ACT_SECONDS = 2.6;
const STROKE_SHARE = 0.4;
const NAME_SPAN = { from: 0.3, letter: 0.32, step: 0.12 };
const OUTLINE = 420;
const ABSORB = [
  [0.55, 0.35],
  [-0.55, -0.35],
  [0.35, -0.55],
  [-0.35, 0.55],
];
const BITE = { type: 0.62, foot: 0.2 };
const EXPOSURE = 0.016;
const QUIET = 0.5;
const VERSO_LINE = 0.62;
const RING_REACH = [1, 1.28, 1.12];
export const STILL_PROGRESS = 0.6;

const SONG: Face = { size: 53, spacing: 0.01 };
const ARTIST: Face = { size: 43, italic: true, spacing: 0.01 };
const LINE: Face = { size: 46, spacing: 0.01 };
const NAME: Face = { size: 38, italic: true, spacing: 0.01 };
const ADDRESS: Face = { size: 34, spacing: 0.05 };

const alpha = (hex: string, amount: number) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${amount})`;
};

export function quietOf({ ink, inkSoft }: Pick<AuraField, "ink" | "inkSoft">): string {
  const firm = hexToOklab(ink);
  return oklabToHex(hexToOklab(inkSoft).map((value, i) => value + (firm[i] - value) * QUIET) as Oklab);
}

export function toDuotone(source: ArrayLike<number>, shade: string, glow: string, out: Uint8ClampedArray): void {
  const dark = Object.values(hexToRgb(shade)) as number[];
  const light = Object.values(hexToRgb(glow)) as number[];
  for (let i = 0; i < source.length; i += 4) {
    const gray = (0.2126 * source[i] + 0.7152 * source[i + 1] + 0.0722 * source[i + 2]) / 255;
    const tone = Math.max(0, Math.min(1, Math.max(0, Math.min(1, (gray - 0.5) * 1.16 + 0.5)) * 1.04));
    for (let k = 0; k < 3; k++) {
      const base = (light[k] * tone) / 255;
      const lift = dark[k] / 255;
      out[i + k] = 255 * (base + lift - base * lift);
    }
    out[i + 3] = 255;
  }
}

export function backFieldOf(field: AuraField): AuraField {
  const colors = crossedColors(field);
  const places = { core: { x: 0.5, y: 0.5, radius: 0.34 }, halo: { x: 0.44, y: 0.36, radius: 0.5 }, veil: { x: 0.56, y: 0.94, radius: 0.46 } };
  return {
    ...field,
    layers: field.layers.map((layer) => {
      const place = places[layer.role];
      const near = field.layers.find(({ role }) => role === layer.role) === layer;
      return { ...layer, color: colors[layer.role], x: near ? place.x : 1 - place.x, y: near ? place.y : 1 - place.y, radius: place.radius };
    }),
  };
}

export function loopTime(progress: number, seconds = CARD.seconds): { time: number; sway: number; signal: AudioSignal } {
  const sway = (1 - Math.cos(progress * TAU)) / 2;
  const breath = (1 - Math.cos(progress * TAU * Math.round(seconds / BREATH_SECONDS))) / 2;
  return { time: STILL_TIME + LOOP_SPAN * (seconds / CARD.seconds) * sway, sway, signal: { rms: 0.3 * breath, bass: 0.55 * breath, mid: 0.2 * breath, treble: 0.15 * breath, flux: 0 } };
}

export function turnEase(value: number): number {
  const v = Math.max(0, Math.min(1, value));
  const eased = v * v * v * (v * (v * 6 - 15) + 10);
  return eased - 0.028 * Math.sin(Math.min(1, v / 0.3) * Math.PI);
}

const wrapped = (progress: number) => (((progress % 1) + 1) % 1) * CARD.seconds;

export function turnAt(progress: number): { face: CardFace; angle: number; share: number } {
  const time = wrapped(progress);
  const turns = turnEase((time - TURN.out) / TURN.outSeconds) + turnEase((time - TURN.home) / TURN.homeSeconds);
  const half = turns * Math.PI;
  const face: CardFace = turns > 0.5 && turns < 1.5 ? "front" : "back";
  return { face, angle: settle(face === "front" ? half - Math.PI : turns >= 1.5 ? half - TAU : half), share: span(turns > 1 ? 2 - turns : turns) };
}

const span = (value: number) => Math.max(0, Math.min(1, value));

const settle = (angle: number) => (Math.abs(angle) < 1e-6 ? 0 : angle);

const anchorOf = (face: CardFace, progress: number) => {
  const leaving = wrapped(progress) < TURN.home;
  const time = face === "back" ? (leaving ? TURN.out : CARD.seconds - 1e-3) : leaving ? TURN.out + TURN.outSeconds : TURN.home;
  return time / CARD.seconds;
};

export function flipAt(to: CardFace, amount: number): { face: CardFace; angle: number; share: number } {
  const turned = turnEase(amount);
  const face = turned > 0.5 ? to : to === "front" ? "back" : "front";
  const share = span(turned);
  return { face, angle: settle((turned - (turned > 0.5 ? 1 : 0)) * Math.PI), share: to === "front" ? share : 1 - share };
}

export interface Act {
  gather: number;
  form: number;
  stop: StopFrame;
}

export function actAt(progress: number): Act {
  const time = wrapped(progress);
  const { index, time: at } = stopFrame(time);
  const played = time >= TURN.home ? 0 : Math.min(ACT_SECONDS, at);
  const share = played / ACT_SECONDS;
  return { gather: gatherAt(share * INTERLUDE_SECONDS, 0), form: share, stop: { index, time: played } };
}

export const strokeForm = (form: number, order: number, count: number) => span((form - (1 - STROKE_SHARE) * (order / Math.max(1, count - 1))) / STROKE_SHARE);

export const letterForm = (form: number, index: number) => span((form - NAME_SPAN.from - NAME_SPAN.step * index) / NAME_SPAN.letter);

export const variantOf = (index: number) => VARIANTS[((index % VARIANTS.length) + VARIANTS.length) % VARIANTS.length];

export function sheenOf(angle: number): { color: string; amount: number } {
  const lean = Math.sin(angle);
  return lean > 0 ? { color: "0, 0, 0", amount: 0.2 * lean ** 1.4 } : { color: "255, 255, 255", amount: 0.16 * (-lean) ** 2 * Math.cos(angle) };
}

export function exposureAt(progress: number, seconds = CARD.seconds): number {
  const breaths = Math.round(seconds / BREATH_SECONDS);
  return EXPOSURE * (0.7 * Math.sin(progress * TAU * breaths) + 0.3 * Math.sin(progress * TAU * (breaths * 2 + 1)));
}

const createDomCanvas = () => document.createElement("canvas");
const createDomPath = (d: string) => new Path2D(d);
const measureDomPath = (d: string) => {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", d);
  return path.getTotalLength();
};
const piecesOf = (d: string) => d.match(/M[^M]+/g) ?? [d];
const reachOf = ({ x = 0, y = 0 }: Stroke, order: number, count: number) => (x || y ? Math.hypot(x, y) / 1000 : 1 - order / count);

export function createCardRenderer({ aura, songs, covers, hues: given }: CardInput, { createCanvas = createDomCanvas, createPath = createDomPath, measurePath = measureDomPath }: Partial<CardTools> = {}): CardRenderer {
  const { field, symbols } = aura;
  const plate = plateOf(aura);
  const quiet = quietOf(field);
  const fields = { front: field, back: backFieldOf(field) };
  const lit = { front: openEdge(prepareAura(fields.front), field), back: openEdge(prepareAura(fields.back), field) };
  const settled = { front: { ...lit.front }, back: { ...lit.back } };
  const grounds = { front: groundOf(fields.front), back: groundOf(fields.back) };
  const around: PreparedAura = { ...grounds.front };
  const lights = { front: createAuraRenderer(lit.front, createCanvas), back: createAuraRenderer(lit.back, createCanvas) };
  const aside = createAuraRenderer(around, createCanvas);
  const hues = given?.length === songs.length ? given : songs.map((_, i) => (field.layers.find(({ track }) => track === i) ?? field.layers[0]).color);
  const ornament = versoOf(plate).map((stroke, order, all) => ({
    ...stroke,
    path: createPath(stroke.d),
    pieces: stroke.star ? [] : piecesOf(stroke.d).map((d) => ({ path: createPath(d), length: measurePath(d) })),
    reach: reachOf(stroke, order, all.length),
  }));
  const queue = ornament.slice(1).sort((a, b) => a.reach - b.reach);
  const strokes = engravingOf(plate).map((stroke) => ({ ...stroke, path: createPath(stroke.d) }));
  const star = createPath(STAR);
  const owned: HTMLCanvasElement[] = [];
  let sheet: Sheet = sheetOf(CARD.width);
  let framed = true;
  let printed = "";
  let pressed = "";
  let surrounded = "";
  let shown: { canvas: HTMLCanvasElement; moment: string } | null = null;

  const own = (width = 1, height = 1) => {
    const canvas = createCanvas();
    canvas.width = width;
    canvas.height = height;
    owned.push(canvas);
    return canvas;
  };

  const etching = own();
  const plateRaw = own();
  const plateInk = own();
  const leaf = own();
  const behind = own();
  const emulsion = own();
  const sheets: Record<CardFace, HTMLCanvasElement[]> = { front: [], back: [] };
  for (const face of FACES) sheets[face] = Array.from({ length: GRAIN_SHEETS }, () => own());
  const film = own(GRAIN_TILE, GRAIN_TILE);
  const filmContext = film.getContext("2d")!;
  const filmImage = filmContext.createImageData(GRAIN_TILE, GRAIN_TILE);
  paintFilm(filmImage.data, GRAIN_TILE);
  filmContext.putImageData(filmImage, 0, 0);

  const thumbs = covers.map((cover) => {
    if (!cover) return null;
    const canvas = own(cover.width, cover.height);
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(cover.width, cover.height);
    toDuotone(cover.data, field.shade, field.glow, image.data);
    ctx.putImageData(image, 0, 0);
    return canvas;
  });

  const paper = (canvas: HTMLCanvasElement, width: number): Context => {
    canvas.width = width;
    canvas.height = Math.round((CARD.height * width) / CARD.width);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(width / CARD.width, width / CARD.width);
    ctx.textBaseline = "alphabetic";
    return ctx;
  };

  const coat = () => {
    const pad = Math.round((FILM_PAD * sheet.width) / CARD.width);
    emulsion.width = sheet.width + pad;
    emulsion.height = sheet.height + pad;
    const ctx = emulsion.getContext("2d")!;
    const pattern = ctx.createPattern(film, "repeat");
    if (!pattern) return;
    const texel = ((224 / GRAIN_TILE) * PIXEL * sheet.width) / CARD.width;
    ctx.scale(texel, texel);
    ctx.globalAlpha = FILM_OPACITY;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, emulsion.width / texel, emulsion.height / texel);
  };

  const rule = (ctx: Context, y: number, from = MARGIN, length = INNER) => {
    ctx.fillStyle = field.hairline;
    ctx.fillRect(from, y, length, PIXEL);
  };

  const ink = (ctx: Context, soft = false) => {
    ctx.fillStyle = soft ? quiet : field.ink;
    return ctx;
  };

  const grainOn = (ctx: Context, face: CardFace, index: number, share = 1, x = sheet.x, y = sheet.y) => {
    ctx.save();
    ctx.translate(-x, -y);
    lights[face].grain(ctx, {
      width: sheet.width,
      height: sheet.height,
      share,
      grainTime: (index + 0.5) / GRAIN_RATE,
      grainSize: Math.max(1, Math.round((PIXEL * 0.8 * sheet.width) / CARD.width)),
    });
    ctx.restore();
  };

  const engrave = (ctx: Context, drawing: (Stroke & { path: Path2D })[], middle: number, unit: number, opacity: number, variant = 0) => {
    const random = seeded(hashString(`gravura:${variant}`));
    const loose = (amount: number) => (variant ? (random() - 0.5) * 2 * amount : 0);
    ctx.strokeStyle = ctx.fillStyle = field.ink;
    ctx.globalAlpha = opacity;
    ctx.save();
    ctx.translate(CENTER, middle);
    ctx.scale(unit, unit);
    for (const { path, star: filled, drop = 0, turn = 0, x = 0, y = 0, scale: size = 1 } of drawing) {
      ctx.save();
      ctx.translate((loose(0.6) * PIXEL) / unit, drop + (loose(0.6) * PIXEL) / unit);
      ctx.rotate(((turn + loose(0.12)) * Math.PI) / 180);
      ctx.translate(x, y);
      ctx.scale(size, size);
      ctx.lineWidth = (ENGRAVING.line * PIXEL * (1 + loose(0.22))) / (unit * size);
      if (filled) ctx.fill(path);
      else ctx.stroke(path);
      ctx.restore();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  };

  const paintEtching = ({ middle, reach, radius, end, rule: floor }: FrontLayout, width: number, variant: number) => {
    const ctx = paper(etching, width);
    engrave(ctx, strokes, middle, radius / ENGRAVING.radius, ENGRAVING.opacity, variant);
    ctx.globalCompositeOperation = "destination-in";
    const upper = ctx.createLinearGradient(0, CROWN - 40, 0, CROWN + 20);
    upper.addColorStop(0, "rgba(0, 0, 0, 0)");
    upper.addColorStop(1, "rgba(0, 0, 0, 1)");
    ctx.fillStyle = upper;
    ctx.fillRect(0, 0, CARD.width, CARD.height);
    const lower = ctx.createLinearGradient(0, floor - 90, 0, floor - 30);
    lower.addColorStop(0, "rgba(0, 0, 0, 1)");
    lower.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = lower;
    ctx.fillRect(0, 0, CARD.width, CARD.height);
    const top = middle + reach + 34;
    const tall = Math.max(280, (end - top) / 2 + 60);
    ctx.translate(CENTER, top + tall);
    ctx.scale(680, tall);
    const hollow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    hollow.addColorStop(0, "rgba(0, 0, 0, 0)");
    hollow.addColorStop(0.86, "rgba(0, 0, 0, 0)");
    hollow.addColorStop(1, "rgba(0, 0, 0, 1)");
    ctx.fillStyle = hollow;
    ctx.fillRect(-20, -20, 40, 40);
    ctx.globalCompositeOperation = "source-over";
  };

  const paintThumb = (ctx: Context, index: number, y: number, size: number) => {
    const thumb = thumbs[index];
    if (thumb) {
      ctx.drawImage(thumb, MARGIN, y, size, size);
      return;
    }
    ctx.strokeStyle = field.hairline;
    ctx.lineWidth = PIXEL;
    ctx.strokeRect(MARGIN + PIXEL / 2, y + PIXEL / 2, size - PIXEL, size - PIXEL);
  };

  const paintSongs = (ctx: Context, plan: FrontLayout) => {
    rule(ctx, plan.rule);
    const pictured = thumbs.some(Boolean);
    const left = MARGIN + (pictured ? plan.thumb + 32 : 0);
    songs.forEach(({ title, artist }, i) => {
      const top = plan.rule + 34 + i * plan.row;
      if (pictured) paintThumb(ctx, i, top, plan.thumb);
      const alone = songs.length === 1;
      const center = top + plan.thumb / 2;
      const number = alone ? 0 : measure(ctx, "00", INDEX) + 20;
      const room = CARD.width - MARGIN - left - number;
      if (!alone) write(ink(ctx, true), `0${i + 1}`, CARD.width - MARGIN, center + 10, INDEX, "right");
      write(ink(ctx), shorten(ctx, title, alone ? SONG : LINE, room), left, center - (alone ? 6 : 5), alone ? SONG : LINE);
      write(ink(ctx, true), shorten(ctx, artist, alone ? ARTIST : NAME, room), left, center + (alone ? 49 : 40), alone ? ARTIST : NAME);
    });
  };

  const steep = (width: number, face: CardFace, variant: number, split: number = CARD.height) => {
    const height = plateRaw.height;
    const ctx = plateInk.getContext("2d")!;
    plateInk.width = width;
    plateInk.height = height;
    const reach = width / CARD.width;
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 1 / ABSORB.length;
    for (const [x, y] of ABSORB) ctx.drawImage(plateRaw, x * reach, y * reach);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-atop";
    const floor = Math.round(split * reach);
    for (const [from, to, share] of [[0, floor, BITE.type], [floor, height, BITE.foot]]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, from, width, to - from);
      ctx.clip();
      grainOn(ctx, face, variant, share);
      ctx.restore();
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  };

  const lay = (ctx: Context, layer: HTMLCanvasElement) => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  };

  const sheetFor = (face: CardFace, width: number, variant: number): Context => {
    const ctx = paper(sheets[face][variant], width);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    grainOn(ctx, face, variant);
    ctx.restore();
    return ctx;
  };

  const setType = (width: number) => {
    const ctx = paper(plateRaw, width);
    const scale = width / CARD.width;
    const plan = layoutFront(ctx, aura, songs.length);

    ctx.font = fontOf(plan.number);
    const box = ctx.measureText(symbols.number);
    const baseline = plan.middle + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
    const shift = plan.number.size * 0.012;
    const halo: [string, number, number][] = [
      [alpha(field.shade, 0.24), 0.11, 0.01],
      [alpha(field.ink, 0.34), 0.026, 0],
      [field.ink, 0.007, 0],
    ];
    ink(ctx);
    for (const [color, blur, drop] of halo) {
      ctx.shadowColor = color;
      ctx.shadowBlur = plan.number.size * blur * scale;
      ctx.shadowOffsetY = plan.number.size * drop * scale;
      write(ctx, symbols.number, CENTER - shift, baseline, plan.number, "center");
    }
    ctx.shadowOffsetY = 0;
    ctx.shadowColor = alpha(field.ink, 0.16);
    ctx.shadowBlur = 3 * scale;
    write(ctx, symbols.number, CENTER - shift, baseline, plan.number, "center");

    ink(ctx, true);
    ctx.fillRect(CENTER - PIXEL / 2, plan.seal - 56, PIXEL, 34);
    ctx.fillRect(CENTER - PIXEL / 2, plan.seal + 22, PIXEL, 34);
    ink(ctx);
    ctx.save();
    ctx.translate(CENTER, plan.seal);
    ctx.scale(1.7, 1.7);
    ctx.fill(star);
    ctx.restore();

    plan.titleLines.forEach((line, i) => write(ctx, line, CENTER, plan.titleTop + plan.title.size * (i * TITLE_LEADING + 0.8), plan.title, "center"));
    plan.readingLines.forEach((line, i) => write(ctx, line, CENTER, plan.readingTop + plan.leading * i + plan.reading.size * 0.86, plan.reading, "center"));
    paintSongs(ctx, plan);
    write(ink(ctx), "aura", MARGIN, FOOT, MARK);
    write(ink(ctx, true), COLOPHON, CARD.width - MARGIN, FOOT, ADDRESS, "right");
    return plan;
  };

  const paintFront = (width: number, variant: number, plan: FrontLayout) => {
    const ctx = sheetFor("front", width, variant);
    paintEtching(plan, width, variant);
    lay(ctx, etching);
    steep(width, "front", variant, plan.rule - 20);
    lay(ctx, plateInk);
  };

  const paintSeal = (ctx: Context, form: number) => {
    const y = CARD.height / 2 + SEAL.size * 0.2;
    ink(ctx).strokeStyle = field.ink;
    ctx.lineWidth = PIXEL * 0.8;
    write(ctx, "aura", CENTER, y, SEAL, "center", (letter, x, base, i) => {
      const drawn = letterForm(form, i);
      if (!drawn) return;
      if (drawn < 1) {
        ctx.setLineDash([OUTLINE * drawn, OUTLINE * 2]);
        ctx.strokeText(letter, x, base);
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = span((drawn - 0.45) / 0.55);
      ctx.fillText(letter, x, base);
      ctx.globalAlpha = 1;
    });
    ctx.globalAlpha = span((form - 0.7) / 0.2);
    for (const turn of [0, Math.PI]) {
      ctx.save();
      ctx.translate(CENTER, CARD.height / 2);
      ctx.rotate(turn);
      write(ink(ctx), plate.numeral, 0, -VERSO.seal, NUMERAL, "center");
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };

  const paintBack = (width: number, variant: number) => {
    const ctx = sheetFor("back", width, variant);
    engrave(ctx, ornament, CARD.height / 2, 1, VERSO_LINE, variant);
    paintSeal(paper(plateRaw, width), 1);
    steep(width, "back", variant);
    lay(ctx, plateInk);
  };

  const traceBack = (ctx: Context, width: number, form: number, variant: number) => {
    const random = seeded(hashString(`gravura:${variant}`));
    ctx.save();
    ctx.scale(width / CARD.width, width / CARD.width);
    ctx.textBaseline = "alphabetic";
    ctx.save();
    ctx.translate(CENTER, CARD.height / 2);
    ctx.strokeStyle = ctx.fillStyle = field.ink;
    ctx.globalAlpha = VERSO_LINE;
    ctx.lineWidth = ENGRAVING.line * PIXEL;
    ctx.stroke(ornament[0].path);
    queue.forEach(({ path, pieces, star: filled, x = 0, y = 0, turn = 0, scale: size = 1 }, order) => {
      const drawn = strokeForm(form, order, queue.length);
      const jitter = [random() - 0.5, random() - 0.5, random() - 0.5];
      if (!drawn) return;
      ctx.save();
      ctx.translate(x + jitter[0] * PIXEL, y + jitter[1] * PIXEL);
      ctx.rotate((turn * Math.PI) / 180);
      if (filled) {
        ctx.scale(size * drawn, size * drawn);
        ctx.fill(path);
      } else {
        ctx.lineWidth = ENGRAVING.line * PIXEL * (1 + jitter[2] * 0.44);
        pieces.forEach((piece, i) => {
          const part = span(drawn * pieces.length - i);
          if (!part) return;
          ctx.setLineDash(part < 1 ? [piece.length * part, piece.length * 2] : []);
          ctx.stroke(piece.path);
        });
      }
      ctx.restore();
    });
    ctx.restore();
    paintSeal(ctx, form);
    ctx.restore();
  };

  const prepare = (width: number, whole: boolean) => {
    const print = `${width}:${whole}`;
    if (printed === print) return;
    printed = print;
    framed = whole;
    sheet = sheetOf(width, whole);
    pressed = surrounded = "";
    shown = null;
    for (const [canvas, wide, tall] of [[leaf, sheet.wide, sheet.tall], [behind, whole ? sheet.width : 1, whole ? sheet.height : 1]] as const) {
      canvas.width = wide;
      canvas.height = tall;
    }
    coat();
    const plan = setType(sheet.wide);
    for (let variant = 0; variant < GRAIN_SHEETS; variant++) paintFront(sheet.wide, variant, plan);
    for (let variant = 0; variant < GRAIN_SHEETS; variant++) paintBack(sheet.wide, variant);
    for (const scratch of [etching, plateRaw, plateInk]) scratch.width = scratch.height = 1;
  };

  const paintRings = (ctx: Context, width: number, gather: number, { index, time }: StopFrame) => {
    const bodies = Math.max(1, Math.min(3, songs.length));
    const scale = width / CARD.width;
    const unit = ((VERSO.medallion - 14) / RING_REACH[bodies - 1]) * scale;
    const random = seeded(hashString(`verso:${index}`));
    const middle = (width * CARD.height) / CARD.width / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, middle * 2);
    ctx.ellipse(width / 2, middle, 128 * scale, 66 * scale, 0, 0, TAU);
    ctx.clip("evenodd");
    ctx.strokeStyle = field.ink;
    ctx.lineCap = "round";
    for (const ring of ringsAt(bodies, gather, time)) etchRing(ctx, ring, { x: width / 2, y: middle }, unit, PIXEL * scale, bodies < 2 ? seeded(hashString(`verso:${index}`)) : random);
    ctx.restore();
  };

  const paintFace = (ctx: Context, face: CardFace, progress: number | null, act: Act, seconds: number) => {
    const { wide: width, tall: height } = sheet;
    const { gather, form, stop } = act;
    const variant = progress === null ? 0 : variantOf(stop.index);
    const { time, signal } = progress === null ? { time: STILL_TIME, signal: null } : loopTime(progress, seconds);
    const staged = face === "back" && gather < 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (staged) stageAura(lit.back, fields.back, hues, gather, stop, 0.5);
    else Object.assign(lit[face], settled[face]);
    lights[face].wash(ctx, { width, height, time: face === "back" ? STILL_TIME + stop.index * 0.21 * (1 - 0.8 * gather) : time, signal: face === "back" ? null : signal, detail: DETAIL });
    if (face === "front") {
      ctx.drawImage(sheets.front[variant], 0, 0);
      return;
    }
    const shift = progress === null ? { x: 0, y: 0 } : registerAt(stop.index);
    const size = (PIXEL * width) / CARD.width;
    if (form < 1) grainOn(ctx, face, variant);
    ctx.save();
    ctx.translate(shift.x * size, shift.y * size);
    paintRings(ctx, width, gather, stop);
    if (form < 1) traceBack(ctx, width, form, variant);
    else ctx.drawImage(sheets.back[variant], 0, 0);
    ctx.restore();
  };

  const press = (face: CardFace, progress: number | null, act: Act, moment: string, seconds = CARD.seconds) => {
    if (pressed === moment) return;
    pressed = moment;
    paintFace(leaf.getContext("2d")!, face, progress, act, seconds);
  };

  const surround = (progress: number, share: number, index: number, moment: string) => {
    if (!framed || surrounded === moment) return;
    surrounded = moment;
    const { width, height } = sheet;
    const ctx = behind.getContext("2d")!;
    const { aura: ground, time } = driftGround(grounds.front, progress);
    if (share < 1) blendAura(ground, driftGround(grounds.back, progress).aura, share);
    Object.assign(around, ground);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.save();
    ctx.translate((width * (1 - GROUND_REACH)) / 2, (height * (1 - GROUND_REACH)) / 2);
    aside.wash(ctx, { width: width * GROUND_REACH, height: height * GROUND_REACH, time, signal: null, detail: GROUND_DETAIL });
    ctx.restore();
    grainOn(ctx, "front", index, 1, 0, 0);
  };

  const develop = (ctx: Context, index: number, exposure: number) => {
    const { width, height } = sheet;
    const [x, y] = FILM_SHIFTS[index % FILM_SHIFTS.length];
    if (!framed) ctx.globalCompositeOperation = "source-atop";
    ctx.drawImage(emulsion, (-x * width) / CARD.width, (-y * width) / CARD.width);
    if (exposure) {
      ctx.fillStyle = exposure > 0 ? `rgba(255, 255, 255, ${exposure})` : `rgba(0, 0, 0, ${-exposure})`;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.globalCompositeOperation = "source-over";
  };

  const spin = (ctx: Context, angle: number) => {
    const { width, height, wide, tall } = sheet;
    const distance = (LEAF.distance * width) / CARD.width;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const size = 1 - LEAF.dip * sin * sin;
    const project = (at: number) => {
      const depth = distance / (distance + at * sin);
      return { x: width / 2 + at * cos * depth, depth };
    };
    ctx.imageSmoothingQuality = "low";
    const step = (wide * size) / LEAF.slices;
    const cut = wide / LEAF.slices;
    const edge = (wide * size) / 2;
    for (let i = 0; i < LEAF.slices; i++) {
      const from = project(i * step - edge);
      const to = project((i + 1) * step - edge);
      const high = tall * size * ((from.depth + to.depth) / 2);
      ctx.drawImage(leaf, i * cut, 0, cut, tall, from.x, (height - high) / 2, Math.max(0.5, to.x - from.x) + 0.6, high);
    }
    const near = project(-edge);
    const far = project(edge);
    const { color, amount } = sheenOf(angle);
    const light = ctx.createLinearGradient(near.x, 0, far.x, 0);
    light.addColorStop(0, `rgba(${color}, ${amount * 0.55})`);
    light.addColorStop(1, `rgba(${color}, ${amount})`);
    if (!framed) ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(near.x, (height - tall * size * near.depth) / 2);
    ctx.lineTo(far.x + 0.6, (height - tall * size * far.depth) / 2);
    ctx.lineTo(far.x + 0.6, (height + tall * size * far.depth) / 2);
    ctx.lineTo(near.x, (height + tall * size * near.depth) / 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  };

  const open = (canvas: HTMLCanvasElement, whole: boolean): Context | null => {
    const ctx = canvas.getContext("2d");
    if (!ctx || !canvas.width || !canvas.height) return null;
    prepare(canvas.width, whole);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    return ctx;
  };

  const compose = (canvas: HTMLCanvasElement, ctx: Context, angle: number, index: number, exposure: number) => {
    const moment = `${pressed}|${surrounded}|${angle}`;
    if (shown?.canvas === canvas && shown.moment === moment) {
      if (!framed) return;
      ctx.fillStyle = "rgba(0, 0, 0, 0.01)";
      ctx.fillRect(0, 0, 1, 1);
      return;
    }
    shown = { canvas, moment };
    if (framed) ctx.drawImage(behind, 0, 0);
    else ctx.clearRect(0, 0, sheet.width, sheet.height);
    if (angle) spin(ctx, angle);
    else ctx.drawImage(leaf, sheet.x, sheet.y);
    develop(ctx, index, exposure);
  };

  const rest = (progress: number, seconds = CARD.seconds) => {
    const stop = stopFrame((((progress % 1) + 1) % 1) * seconds);
    return { act: { gather: 1, form: 1, stop }, at: stop.time / seconds, variant: variantOf(stop.index) };
  };

  return {
    drawFace(canvas, face, progress = null, { framed: whole = true } = {}) {
      const ctx = open(canvas, whole);
      if (!ctx) return;
      const share = face === "front" ? 1 : 0;
      if (progress === null) {
        press(face, null, { gather: 1, form: 1, stop: { index: 0, time: 0 } }, `retrato:${face}`);
        surround(0, share, 0, `retrato:${face}`);
        compose(canvas, ctx, 0, 0, 0);
        return;
      }
      const { act, at, variant } = rest(progress);
      press(face, at, act, `posto:${face}:${act.stop.index}`);
      surround(at, share, variant, `posto:${face}:${act.stop.index}`);
      compose(canvas, ctx, 0, variant, exposureAt(at));
    },
    drawTurn(canvas, to, amount, progress, { framed: whole = true } = {}) {
      const ctx = open(canvas, whole);
      if (!ctx) return;
      const { face, angle, share } = flipAt(to, amount);
      const { act, at, variant } = rest(progress);
      press(face, at, act, `posto:${face}:${act.stop.index}`);
      surround(at, share, variant, `giro:${share}:${act.stop.index}`);
      compose(canvas, ctx, angle, variant, exposureAt(at));
    },
    drawScene(canvas, progress, { mode = "flip", framed: whole = true } = {}) {
      const ctx = open(canvas, whole);
      if (!ctx) return;
      if (mode === "front") {
        const seconds = VIDEO_SECONDS.front;
        const { act, at, variant } = rest(progress, seconds);
        press("front", at, act, `aberta:${act.stop.index}`, seconds);
        surround(at, 1, variant, `aberta:${act.stop.index}`);
        compose(canvas, ctx, 0, variant, exposureAt(at, seconds));
        return;
      }
      const { face, angle, share } = turnAt(progress);
      const act = actAt(progress);
      const { index, time } = stopFrame(wrapped(progress));
      const at = time / CARD.seconds;
      const anchor = angle ? anchorOf(face, progress) : at;
      press(face, anchor, angle ? actAt(anchor) : act, `${face}:${angle ? `giro:${anchor}` : index}`);
      const beat = angle ? Math.floor(wrapped(progress) * GROUND_RATE) : index;
      surround(at, share, variantOf(index), `${angle ? "giro" : "pouso"}:${face}:${beat}`);
      compose(canvas, ctx, angle, variantOf(index), exposureAt(at));
    },
    dispose() {
      for (const face of FACES) lights[face].dispose();
      aside.dispose();
      for (const canvas of owned) canvas.width = canvas.height = 0;
      owned.length = 0;
      printed = "";
      pressed = surrounded = "";
      shown = null;
    },
  };
}
