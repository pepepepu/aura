import type { Aura } from "./aura";
import { createAuraRenderer, GRAIN_TILE, paintFilm, prepareAura, STILL_TIME, type AudioSignal } from "./auraRender";
import { hexToRgb } from "./color";
import { ENGRAVING, engravingOf, STAR } from "./engraving";
import { plateOf } from "./plate";

export const CARD = { width: 1080, height: 1920, seconds: 6 };
export const CARD_SAFE = { top: 250, bottom: 330 };

export interface CardSong {
  title: string;
  artist: string;
}

export interface CardInput {
  aura: Aura;
  songs: readonly CardSong[];
  covers: readonly (ImageData | null)[];
}

export interface CardTools {
  createCanvas: () => HTMLCanvasElement;
  createPath: (d: string) => Path2D;
}

export interface CardRenderer {
  draw(canvas: HTMLCanvasElement, progress?: number | null): void;
  dispose(): void;
}

export interface FontSource {
  load(font: string, text: string): Promise<ArrayLike<unknown>>;
}

interface Face {
  size: number;
  italic?: boolean;
  weight?: number;
  spacing?: number;
}

type Context = CanvasRenderingContext2D;

const FAMILY = '"Libre Caslon Condensed"';
const PIXEL = CARD.width / 390;
const MARGIN = 84;
const INNER = CARD.width - MARGIN * 2;
const CENTER = CARD.width / 2;
const HEAD = 296;
const FOOT = 1432;
const THUMB = 112;
const FILM_OPACITY = 0.085;
const LOOP_SPAN = 8;
const BREATHS = 2;
const FONT_TIMEOUT_MS = 6000;
const TAU = Math.PI * 2;

const MICRO: Face = { size: 30, weight: 500, spacing: 0.24 };
const READING: Face = { size: 50, italic: true, spacing: 0.01 };
const SONG: Face = { size: 44, spacing: 0.01 };
const ARTIST: Face = { size: 37, italic: true, spacing: 0.01 };
const LINE: Face = { size: 32, spacing: 0.01 };
const PAIR: Face = { size: 38, spacing: 0.01 };
const STEP: Face = { size: 24, weight: 500, spacing: 0.06 };
const MARK: Face = { size: 58, italic: true, spacing: -0.02 };

const fontOf = ({ size, italic, weight = 400 }: Face) => `${italic ? "italic" : "normal"} ${weight} ${size}px ${FAMILY}, Georgia, serif`;
const alpha = (hex: string, amount: number) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${amount})`;
};

const sentencesOf = (reading: string) => (reading.match(/[^.]+\./g) ?? [reading]).map((sentence) => sentence.trim());

export function cardTexts({ aura, songs }: Pick<CardInput, "aura" | "songs">): { roman: string; medium: string; italic: string } {
  const { number, archetype, reading } = aura.symbols;
  const { heading, field } = plateOf(aura);
  return {
    roman: [number, archetype, ...songs.map(({ title }) => title), "…"].join(" "),
    medium: `${heading} ${field} 01 02 03`.toUpperCase(),
    italic: [reading, ...songs.map(({ artist }) => artist), "aura…"].join(" "),
  };
}

export async function loadCardFonts(input: Pick<CardInput, "aura" | "songs">, fonts: FontSource = document.fonts, timeout = FONT_TIMEOUT_MS): Promise<boolean> {
  const { roman, medium, italic } = cardTexts(input);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeout);
  });
  const jobs = [
    fonts.load(`normal 400 100px ${FAMILY}`, roman),
    fonts.load(`normal 500 100px ${FAMILY}`, medium),
    fonts.load(`italic 400 100px ${FAMILY}`, italic),
  ];
  try {
    return await Promise.race([Promise.all(jobs).then((faces) => faces.every((face) => face.length > 0)), late]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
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

const measure = (ctx: Context, text: string, face: Face) => {
  ctx.font = fontOf(face);
  return ctx.measureText(text).width + face.size * (face.spacing ?? 0) * Math.max(0, [...text].length - 1);
};

function write(ctx: Context, text: string, x: number, y: number, face: Face, align: "left" | "center" | "right" = "left"): number {
  const width = measure(ctx, text, face);
  const start = align === "left" ? x : align === "right" ? x - width : x - width / 2;
  const gap = face.size * (face.spacing ?? 0);
  ctx.textAlign = "left";
  if (!gap) {
    ctx.fillText(text, start, y);
    return width;
  }
  let before = "";
  [...text].forEach((letter, i) => {
    ctx.fillText(letter, start + ctx.measureText(before + letter).width - ctx.measureText(letter).width + gap * i, y);
    before += letter;
  });
  return width;
}

function wrap(ctx: Context, text: string, face: Face, limit: number): string[] {
  const words = text.split(" ");
  const flow = (width: number) => {
    const lines: string[] = [];
    for (const word of words) {
      const last = lines[lines.length - 1];
      if (last !== undefined && measure(ctx, `${last} ${word}`, face) <= width) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    return lines;
  };
  const count = flow(limit).length;
  let low = limit / Math.max(1, count);
  let high = limit;
  for (let i = 0; i < 9; i++) {
    const middle = (low + high) / 2;
    const lines = flow(middle);
    if (lines.length === count && lines.every((line) => measure(ctx, line, face) <= middle)) high = middle;
    else low = middle;
  }
  return flow(high);
}

function shorten(ctx: Context, text: string, face: Face, limit: number): string {
  if (measure(ctx, text, face) <= limit) return text;
  const letters = [...text];
  while (letters.length > 1 && measure(ctx, `${letters.join("").trimEnd()}…`, face) > limit) letters.pop();
  return `${letters.join("").trimEnd()}…`;
}

interface Layout {
  number: Face;
  title: Face;
  titleLines: string[];
  lines: string[];
  middle: number;
  reach: number;
  radius: number;
  seal: number;
  titleTop: number;
  textTop: number;
  end: number;
}

export function layoutCard(ctx: Context, aura: Aura): Layout {
  const { number, archetype, reading } = aura.symbols;
  const lines = sentencesOf(reading).flatMap((sentence) => wrap(ctx, sentence, READING, INNER * 0.9));
  const top = HEAD + 34;
  const bottom = FOOT - 52;
  for (let shrink = 1; ; shrink -= 0.04) {
    const numeral: Face = { size: (number.length > 3 ? 540 : 690) * shrink, spacing: -0.055 };
    const title: Face = { size: 122 * Math.max(0.8, shrink), spacing: -0.02 };
    const titleLines = wrap(ctx, archetype, title, INNER);
    ctx.font = fontOf(numeral);
    const box = ctx.measureText(number);
    const reach = (box.actualBoundingBoxAscent + box.actualBoundingBoxDescent) / 2;
    const gap = 104 * shrink;
    const sealSpace = 146 * Math.max(0.8, shrink);
    const titleHeight = titleLines.length * title.size;
    const textHeight = lines.length * READING.size * 1.3;
    const total = gap + reach * 2 + sealSpace + titleHeight + 26 + textHeight;
    if (total > bottom - top && shrink > 0.5) continue;
    const start = top + Math.max(0, bottom - top - total) * 0.4;
    const middle = start + gap + reach;
    const titleTop = middle + reach + sealSpace;
    const textTop = titleTop + titleHeight + 26;
    return { number: numeral, title, titleLines, lines, middle, reach, radius: Math.min(middle - top - 4, 400), seal: middle + reach + sealSpace / 2, titleTop, textTop, end: textTop + textHeight };
  }
}

export function loopTime(progress: number): { time: number; sway: number; signal: AudioSignal } {
  const sway = (1 - Math.cos(progress * TAU)) / 2;
  const breath = (1 - Math.cos(progress * TAU * BREATHS)) / 2;
  return { time: STILL_TIME + LOOP_SPAN * sway, sway, signal: { rms: 0.3 * breath, bass: 0.55 * breath, mid: 0.2 * breath, treble: 0.15 * breath, flux: 0 } };
}

const createDomCanvas = () => document.createElement("canvas");
const createDomPath = (d: string) => new Path2D(d);

export function createCardRenderer({ aura, songs, covers }: CardInput, { createCanvas = createDomCanvas, createPath = createDomPath }: Partial<CardTools> = {}): CardRenderer {
  const { field, symbols } = aura;
  const plate = plateOf(aura);
  const light = createAuraRenderer(prepareAura(field), createCanvas);
  const strokes = engravingOf(plate).map((stroke) => ({ ...stroke, path: createPath(stroke.d) }));
  const star = createPath(STAR);
  const owned: HTMLCanvasElement[] = [];
  let layout: Layout | null = null;
  let printed = 0;

  const own = (width: number, height: number) => {
    const canvas = createCanvas();
    canvas.width = width;
    canvas.height = height;
    owned.push(canvas);
    return canvas;
  };

  const print = own(1, 1);
  const etching = own(1, 1);
  const mask = own(1, 1);
  const sheet = own(1, 1);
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

  const paintThumb = (ctx: Context, index: number, x: number, y: number) => {
    const thumb = thumbs[index];
    if (thumb) {
      ctx.drawImage(thumb, x, y, THUMB, THUMB);
      return;
    }
    ctx.strokeStyle = field.hairline;
    ctx.lineWidth = PIXEL;
    ctx.strokeRect(x + PIXEL / 2, y + PIXEL / 2, THUMB - PIXEL, THUMB - PIXEL);
  };

  const paintFoot = (ctx: Context) => {
    ctx.fillStyle = field.hairline;
    ctx.fillRect(MARGIN, FOOT, INNER, PIXEL);
    const top = FOOT + 34;
    ctx.fillStyle = field.ink;
    const mark = write(ctx, "aura", CARD.width - MARGIN, top + 74, MARK, "right");
    const visible = thumbs.some(Boolean) ? songs.length : 0;
    for (let i = 0; i < visible; i++) paintThumb(ctx, i, MARGIN + i * (THUMB + 14), top);
    const left = MARGIN + (visible ? visible * (THUMB + 14) + 16 : 0);
    const room = CARD.width - MARGIN - mark - 36 - left;
    if (songs.length === 1) {
      ctx.fillStyle = field.ink;
      write(ctx, shorten(ctx, songs[0].title, SONG, room), left, top + 46, SONG);
      ctx.fillStyle = field.inkSoft;
      write(ctx, shorten(ctx, songs[0].artist, ARTIST, room), left, top + 94, ARTIST);
      return;
    }
    const pair = songs.length === 2;
    const face = pair ? PAIR : LINE;
    songs.forEach(({ title }, i) => {
      const y = pair ? top + 42 + i * 52 : top + 26 + i * 41;
      ctx.fillStyle = field.inkSoft;
      write(ctx, `0${i + 1}`, left, y, STEP);
      ctx.fillStyle = field.ink;
      write(ctx, shorten(ctx, title, face, room - 44), left + 44, y, face);
    });
  };

  const paintPrint = (width: number): Layout => {
    const scale = width / CARD.width;
    print.width = width;
    print.height = Math.round(CARD.height * scale);
    const ctx = print.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.textBaseline = "alphabetic";
    const plan = layoutCard(ctx, aura);
    const middleLine = HEAD - MICRO.size * 0.32;

    ctx.fillStyle = field.inkSoft;
    const left = write(ctx, plate.heading.toUpperCase(), MARGIN, HEAD, MICRO);
    const right = write(ctx, plate.field.toUpperCase(), CARD.width - MARGIN, HEAD, MICRO, "right");
    ctx.fillStyle = field.hairline;
    ctx.fillRect(MARGIN + left + 36, middleLine, INNER - left - right - 72, PIXEL);

    ctx.font = fontOf(plan.number);
    const box = ctx.measureText(symbols.number);
    const baseline = plan.middle + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
    const shift = plan.number.size * 0.012;
    const halo: [string, number, number][] = [
      [alpha(field.shade, 0.24), 0.11, 0.01],
      [alpha(field.ink, 0.34), 0.026, 0],
      [field.ink, 0.007, 0],
    ];
    ctx.fillStyle = field.ink;
    for (const [color, blur, drop] of halo) {
      ctx.shadowColor = color;
      ctx.shadowBlur = plan.number.size * blur * scale;
      ctx.shadowOffsetY = plan.number.size * drop * scale;
      write(ctx, symbols.number, CENTER - shift, baseline, plan.number, "center");
    }
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = ctx.shadowOffsetY = 0;
    write(ctx, symbols.number, CENTER - shift, baseline, plan.number, "center");

    ctx.fillStyle = field.inkSoft;
    ctx.fillRect(CENTER - PIXEL / 2, plan.seal - 46, PIXEL, 28);
    ctx.fillRect(CENTER - PIXEL / 2, plan.seal + 18, PIXEL, 28);
    ctx.fillStyle = field.ink;
    ctx.save();
    ctx.translate(CENTER, plan.seal);
    ctx.scale(1.5, 1.5);
    ctx.fill(star);
    ctx.restore();

    plan.titleLines.forEach((line, i) => write(ctx, line, CENTER, plan.titleTop + plan.title.size * (i + 0.8), plan.title, "center"));
    plan.lines.forEach((line, i) => write(ctx, line, CENTER, plan.textTop + READING.size * (i * 1.3 + 0.92), READING, "center"));
    paintFoot(ctx);
    printed = width;
    return plan;
  };

  const paintEtching = ({ middle, radius }: Layout, width: number, sway: number) => {
    const scale = width / CARD.width;
    const height = Math.round(CARD.height * scale);
    if (etching.width !== width) {
      etching.width = width;
      etching.height = height;
    }
    const ctx = etching.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, width, height);
    const unit = (radius / ENGRAVING.radius) * scale * (1 + ENGRAVING.growth * sway);
    ctx.strokeStyle = ctx.fillStyle = field.ink;
    ctx.save();
    ctx.translate(CENTER * scale, middle * scale);
    ctx.rotate((ENGRAVING.turn * sway * Math.PI) / 180);
    ctx.scale(unit, unit);
    for (const { path, star: filled, drop = 0, turn = 0, x = 0, y = 0, scale: size = 1 } of strokes) {
      ctx.save();
      ctx.translate(0, drop);
      ctx.rotate((turn * Math.PI) / 180);
      ctx.translate(x, y);
      ctx.scale(size, size);
      ctx.lineWidth = (ENGRAVING.line * PIXEL * scale) / (unit * size);
      if (filled) ctx.fill(path);
      else ctx.stroke(path);
      ctx.restore();
    }
    ctx.restore();
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, 0, 0);
  };

  const paintMask = ({ middle, reach, end }: Layout, width: number) => {
    const scale = width / CARD.width;
    mask.width = width;
    mask.height = Math.round(CARD.height * scale);
    const ctx = mask.getContext("2d")!;
    const upper = ctx.createLinearGradient(0, (HEAD + 26) * scale, 0, (HEAD + 60) * scale);
    upper.addColorStop(0, "rgba(0, 0, 0, 0)");
    upper.addColorStop(1, "rgba(0, 0, 0, 1)");
    ctx.fillStyle = upper;
    ctx.fillRect(0, 0, mask.width, mask.height);
    const top = middle + reach + 24;
    const tall = Math.max(260, (end - top) / 2 + 40);
    ctx.globalCompositeOperation = "destination-in";
    ctx.setTransform(640 * scale, 0, 0, tall * scale, CENTER * scale, (top + tall) * scale);
    const hollow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    hollow.addColorStop(0, "rgba(0, 0, 0, 0)");
    hollow.addColorStop(0.86, "rgba(0, 0, 0, 0)");
    hollow.addColorStop(1, "rgba(0, 0, 0, 1)");
    ctx.fillStyle = hollow;
    ctx.fillRect(-20, -20, 40, 40);
  };

  const paintFilmSheet = (width: number) => {
    const scale = width / CARD.width;
    sheet.width = width;
    sheet.height = Math.round(CARD.height * scale);
    const ctx = sheet.getContext("2d")!;
    const pattern = ctx.createPattern(film, "repeat");
    if (!pattern) return;
    const texel = (224 / GRAIN_TILE) * PIXEL * scale;
    ctx.scale(texel, texel);
    ctx.globalAlpha = FILM_OPACITY;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, sheet.width / texel, sheet.height / texel);
  };

  return {
    draw(canvas, progress = null) {
      const { width, height } = canvas;
      const ctx = canvas.getContext("2d");
      if (!ctx || !width || !height) return;
      const scale = width / CARD.width;
      const { time, sway, signal } = progress === null ? { time: STILL_TIME, sway: 0, signal: null } : loopTime(progress);
      if (!layout || printed !== width) {
        layout = paintPrint(width);
        paintMask(layout, width);
        paintFilmSheet(width);
      }
      paintEtching(layout, width, sway);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      light.draw(ctx, { width, height, time, signal, grainTime: STILL_TIME + (progress ?? 0) * CARD.seconds, grainSize: Math.max(1, Math.round(PIXEL * 0.8 * scale)) });
      ctx.globalAlpha = ENGRAVING.opacity;
      ctx.drawImage(etching, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(print, 0, 0);
      ctx.drawImage(sheet, 0, 0);
    },
    dispose() {
      light.dispose();
      for (const canvas of owned) canvas.width = canvas.height = 0;
      owned.length = 0;
      layout = null;
      printed = 0;
    },
  };
}
