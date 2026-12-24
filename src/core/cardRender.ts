import type { AuraField } from "./aura";
import { createAuraRenderer, GRAIN_TILE, paintFilm, prepareAura, STILL_TIME, type AudioSignal, type PreparedAura } from "./auraRender";
import { CARD, COLOPHON, FACES, fontOf, CROWN, FOOT, INDEX, INNER, layoutFront, MARGIN, MARK, measure, NUMERAL, SEAL, shorten, TITLE_LEADING, write, type CardFace, type CardText, type Face, type FrontLayout } from "./cardLayout";
import { hexToRgb } from "./color";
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

export interface CardRenderer {
  drawFace(canvas: HTMLCanvasElement, face: CardFace, progress?: number | null): void;
  drawScene(canvas: HTMLCanvasElement, progress: number, open?: boolean): void;
  dispose(): void;
}

type Context = CanvasRenderingContext2D;

const PIXEL = CARD.width / 390;
const CENTER = CARD.width / 2;
const FILM_OPACITY = 0.085;
const LOOP_SPAN = 8;
const BREATHS = 3;
const VARIANTS = [0, 1, 2, 3, 1, 0, 3, 2, 0, 2, 1, 3];
const TAU = Math.PI * 2;
const DETAIL = 9_000;
const GROUND_DETAIL = 1_600;
const GRAIN_SHEETS = 4;
const GRAIN_RATE = 12;
const LEAF = { dip: 0.16, distance: 3_600, slices: 40 };
const TURN = { out: 3.3, outSeconds: 1, home: 8.5, homeSeconds: 0.9 };
const HAZE = 0.5;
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
const SOFTNESS = 0.11;
const FOCUS = { from: 0.42, seconds: 0.75 };
const EXPOSURE = 0.016;
const VERSO_LINE = 0.62;
const RING_REACH = [1, 1.28, 1.12];
export const STILL_PROGRESS = 0.6;

const SONG: Face = { size: 50, spacing: 0.01 };
const ARTIST: Face = { size: 40, italic: true, spacing: 0.01 };
const LINE: Face = { size: 42, spacing: 0.01 };
const NAME: Face = { size: 34, italic: true, spacing: 0.01 };
const ADDRESS: Face = { size: 31, spacing: 0.05 };

const alpha = (hex: string, amount: number) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${amount})`;
};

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
  const order = ["core", "halo", "veil"] as const;
  const colors = order.map((role) => (field.layers.find((layer) => layer.role === role) ?? field.layers[0]).color);
  const places = { core: { x: 0.5, y: 0.5, radius: 0.34 }, halo: { x: 0.44, y: 0.36, radius: 0.5 }, veil: { x: 0.56, y: 0.94, radius: 0.46 } };
  return {
    ...field,
    layers: field.layers.map((layer) => {
      const place = places[layer.role];
      const near = field.layers.find(({ role }) => role === layer.role) === layer;
      return { ...layer, color: colors[(order.indexOf(layer.role) + 1) % order.length], x: near ? place.x : 1 - place.x, y: near ? place.y : 1 - place.y, radius: place.radius };
    }),
  };
}

export function loopTime(progress: number): { time: number; sway: number; signal: AudioSignal } {
  const sway = (1 - Math.cos(progress * TAU)) / 2;
  const breath = (1 - Math.cos(progress * TAU * BREATHS)) / 2;
  return { time: STILL_TIME + LOOP_SPAN * sway, sway, signal: { rms: 0.3 * breath, bass: 0.55 * breath, mid: 0.2 * breath, treble: 0.15 * breath, flux: 0 } };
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
  const angle = face === "front" ? half - Math.PI : turns >= 1.5 ? half - TAU : half;
  return { face, angle: Math.abs(angle) < 1e-6 ? 0 : angle, share: Math.max(0, Math.min(1, turns > 1 ? 2 - turns : turns)) };
}

const anchorOf = (face: CardFace, progress: number) => {
  const leaving = wrapped(progress) < TURN.home;
  const time = face === "back" ? (leaving ? TURN.out : CARD.seconds - 1e-3) : leaving ? TURN.out + TURN.outSeconds : TURN.home;
  return time / CARD.seconds;
};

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

const span = (value: number) => Math.max(0, Math.min(1, value));

export const strokeForm = (form: number, order: number, count: number) => span((form - (1 - STROKE_SHARE) * (order / Math.max(1, count - 1))) / STROKE_SHARE);

export const letterForm = (form: number, index: number) => span((form - NAME_SPAN.from - NAME_SPAN.step * index) / NAME_SPAN.letter);

export const variantOf = (index: number) => VARIANTS[((index % VARIANTS.length) + VARIANTS.length) % VARIANTS.length];

export function sheenOf(angle: number): { color: string; amount: number } {
  const lean = Math.sin(angle);
  return lean > 0 ? { color: "0, 0, 0", amount: 0.3 * lean ** 1.4 } : { color: "255, 255, 255", amount: 0.2 * (-lean) ** 2 * Math.cos(angle) };
}

export function focusAt(progress: number): number {
  const time = wrapped(progress);
  if (time < TURN.out || time >= TURN.home) return 1;
  const v = span((time - TURN.out - TURN.outSeconds) / FOCUS.seconds);
  return FOCUS.from + (1 - FOCUS.from) * v * v * (3 - 2 * v);
}

export const exposureAt = (progress: number) => EXPOSURE * (0.7 * Math.sin(progress * TAU * 3) + 0.3 * Math.sin(progress * TAU * 7));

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
  const fields = { front: field, back: backFieldOf(field) };
  const lit = { front: prepareAura(fields.front), back: prepareAura(fields.back) };
  const settled = { front: { ...lit.front }, back: { ...lit.back } };
  const around: PreparedAura = { ...lit.back };
  const lights = { front: createAuraRenderer(lit.front, createCanvas), back: createAuraRenderer(lit.back, createCanvas) };
  const beneath: PreparedAura = { ...lit.back };
  const haze = (lit.front.layers[field.layers.findIndex(({ role }) => role === "veil")] ?? lit.front.layers[0]).color;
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
  let printed = 0;
  let pressed = "";
  let surrounded = "";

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
  const soft = own();
  const leaf = own();
  const behind = own();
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

  const coat = (ctx: Context) => {
    const pattern = ctx.createPattern(film, "repeat");
    if (!pattern) return;
    const texel = (224 / GRAIN_TILE) * PIXEL;
    ctx.save();
    ctx.scale(texel, texel);
    ctx.globalAlpha = FILM_OPACITY;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, CARD.width / texel, CARD.height / texel);
    ctx.restore();
  };

  const rule = (ctx: Context, y: number, from = MARGIN, length = INNER) => {
    ctx.fillStyle = field.hairline;
    ctx.fillRect(from, y, length, PIXEL);
  };

  const ink = (ctx: Context, soft = false) => {
    ctx.fillStyle = soft ? field.inkSoft : field.ink;
    return ctx;
  };

  const grainOn = (ctx: Context, face: CardFace, width: number, height: number, index: number, share = 1) =>
    lights[face].grain(ctx, {
      width,
      height,
      share,
      grainTime: (index + 0.5) / GRAIN_RATE,
      grainSize: Math.max(1, Math.round((PIXEL * 0.8 * width) / CARD.width)),
    });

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
      write(ink(ctx, true), shorten(ctx, artist, alone ? ARTIST : NAME, room), left, center + (alone ? 46 : 38), alone ? ARTIST : NAME);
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
      grainOn(ctx, face, width, height, variant, share);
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
    const height = sheets[face][variant].height;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    grainOn(ctx, face, width, height, variant);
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

  const blurType = () => {
    soft.width = Math.max(1, Math.round(plateRaw.width * SOFTNESS));
    soft.height = Math.max(1, Math.round(plateRaw.height * SOFTNESS));
    const ctx = soft.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(plateRaw, 0, 0, soft.width, soft.height);
  };

  const paintFront = (width: number, variant: number, plan: FrontLayout) => {
    const ctx = sheetFor("front", width, variant);
    paintEtching(plan, width, variant);
    lay(ctx, etching);
    steep(width, "front", variant, plan.rule - 20);
    lay(ctx, plateInk);
    coat(ctx);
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
    coat(ctx);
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
    coat(ctx);
    ctx.restore();
  };

  const prepare = (width: number) => {
    if (printed === width) return;
    printed = width;
    const plan = setType(width);
    blurType();
    for (let variant = 0; variant < GRAIN_SHEETS; variant++) paintFront(width, variant, plan);
    for (let variant = 0; variant < GRAIN_SHEETS; variant++) paintBack(width, variant);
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

  const paintFace = (ctx: Context, face: CardFace, progress: number | null, width: number, act: Act, focus = 1) => {
    prepare(width);
    const height = Math.round((CARD.height * width) / CARD.width);
    const { gather, form, stop } = act;
    const variant = progress === null ? 0 : variantOf(stop.index);
    const { time, signal } = progress === null ? { time: STILL_TIME, signal: null } : loopTime(progress);
    const staged = face === "back" && gather < 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (staged) stageAura(lit.back, fields.back, hues, gather, stop, 0.5);
    else Object.assign(lit[face], settled[face]);
    lights[face].wash(ctx, { width, height, time: face === "back" ? STILL_TIME + stop.index * 0.21 * (1 - 0.8 * gather) : time, signal: face === "back" ? null : signal, detail: DETAIL });
    const exposure = progress === null ? 0 : exposureAt(progress);
    const expose = () => {
      if (!exposure) return;
      ctx.fillStyle = exposure > 0 ? `rgba(255, 255, 255, ${exposure})` : `rgba(0, 0, 0, ${-exposure})`;
      ctx.fillRect(0, 0, width, height);
    };
    if (face === "front") {
      if (focus < 1) {
        grainOn(ctx, face, width, height, variant);
        ctx.globalAlpha = Math.min(1, (1 - focus) * 1.7);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(soft, 0, 0, width, height);
        ctx.globalAlpha = focus;
      }
      ctx.drawImage(sheets.front[variant], 0, 0);
      ctx.globalAlpha = 1;
      expose();
      return;
    }
    const shift = progress === null ? { x: 0, y: 0 } : registerAt(stop.index);
    const size = (PIXEL * width) / CARD.width;
    if (form < 1) grainOn(ctx, face, width, height, variant);
    ctx.save();
    ctx.translate(shift.x * size, shift.y * size);
    paintRings(ctx, width, gather, stop);
    if (form < 1) traceBack(ctx, width, form, variant);
    else ctx.drawImage(sheets.back[variant], 0, 0);
    ctx.restore();
    expose();
  };

  const press = (face: CardFace, progress: number, width: number, height: number, act: Act, moment: string, focus = 1) => {
    if (pressed === moment) return;
    pressed = moment;
    if (leaf.width !== width) {
      leaf.width = width;
      leaf.height = height;
    }
    paintFace(leaf.getContext("2d")!, face, progress, width, act, focus);
  };

  const paintAround = (width: number, height: number, share: number, lean: number, act: Act) => {
    if (behind.width !== width) {
      behind.width = width;
      behind.height = height;
    }
    const ctx = behind.getContext("2d")!;
    stageAura(beneath, fields.back, hues, act.gather, act.stop, 0.5);
    Object.assign(around, settled.front, { motion: { ...settled.front.motion } });
    blendAura(around, beneath, share);
    around.surface = around.surface.map((value, i) => value + (haze[i] - value) * HAZE * lean * lean) as PreparedAura["surface"];
    aside.wash(ctx, { width, height, time: STILL_TIME, signal: null, detail: GROUND_DETAIL });
    grainOn(ctx, "front", width, height, act.stop.index);
  };

  return {
    drawFace(canvas, face, progress = null) {
      const ctx = canvas.getContext("2d");
      const { width, height } = canvas;
      if (!ctx || !width || !height) return;
      if (progress === null) {
        paintFace(ctx, face, null, width, { gather: 1, form: 1, stop: { index: 0, time: 0 } });
        return;
      }
      const stop = stopFrame(wrapped(progress));
      press(face, stop.time / CARD.seconds, width, height, { gather: 1, form: 1, stop }, `posto:${face}:${width}:${stop.index}`);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(leaf, 0, 0);
    },
    drawScene(canvas, progress, open = false) {
      const { width, height } = canvas;
      const ctx = canvas.getContext("2d");
      if (!ctx || !width || !height) return;
      const { face, angle, share } = turnAt(progress);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      const act = actAt(progress);
      const anchor = angle ? anchorOf(face, progress) : stopFrame(wrapped(progress)).time / CARD.seconds;
      press(face, anchor, width, height, angle ? actAt(anchor) : act, `${face}:${width}:${angle ? `giro:${anchor}` : act.stop.index}`, focusAt(anchor));
      if (!angle) {
        ctx.drawImage(leaf, 0, 0);
        return;
      }
      if (open) ctx.clearRect(0, 0, width, height);
      else {
        const backdrop = `${width}:${act.stop.index}`;
        if (surrounded !== backdrop) paintAround(width, height, share, Math.sin(angle), act);
        surrounded = backdrop;
        ctx.drawImage(behind, 0, 0);
      }
      const distance = (LEAF.distance * width) / CARD.width;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const size = 1 - LEAF.dip * sin * sin;
      const wide = width * size;
      const tall = height * size;
      const project = (at: number) => {
        const depth = distance / (distance + at * sin);
        return { x: width / 2 + at * cos * depth, depth };
      };
      ctx.imageSmoothingQuality = "low";
      const step = wide / LEAF.slices;
      const cut = width / LEAF.slices;
      for (let i = 0; i < LEAF.slices; i++) {
        const from = project(i * step - wide / 2);
        const to = project((i + 1) * step - wide / 2);
        const span = tall * ((from.depth + to.depth) / 2);
        ctx.drawImage(leaf, i * cut, 0, cut, height, from.x, (height - span) / 2, Math.max(0.5, to.x - from.x) + 0.6, span);
      }
      const near = project(-wide / 2);
      const far = project(wide / 2);
      const { color, amount } = sheenOf(angle);
      const light = ctx.createLinearGradient(near.x, 0, far.x, 0);
      light.addColorStop(0, `rgba(${color}, ${amount * 0.55})`);
      light.addColorStop(1, `rgba(${color}, ${amount})`);
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.moveTo(near.x, (height - tall * near.depth) / 2);
      ctx.lineTo(far.x + 0.6, (height - tall * far.depth) / 2);
      ctx.lineTo(far.x + 0.6, (height + tall * far.depth) / 2);
      ctx.lineTo(near.x, (height + tall * near.depth) / 2);
      ctx.fill();
    },
    dispose() {
      for (const face of FACES) lights[face].dispose();
      aside.dispose();
      for (const canvas of owned) canvas.width = canvas.height = 0;
      owned.length = 0;
      printed = 0;
      pressed = surrounded = "";
    },
  };
}
