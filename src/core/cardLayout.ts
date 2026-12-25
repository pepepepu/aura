import type { Aura } from "./aura";
import { plateOf } from "./plate";

export const CARD = { width: 1080, height: 1920, seconds: 9.4 };
export const CARD_SAFE = { top: 104, bottom: 104 };
export const MAT = 0.09;
export const SWING = 0.032;
export const COLOPHON = "aaauraaa.vercel.app";

export type VideoMode = "front" | "flip";
export const VIDEO_SECONDS: Record<VideoMode, number> = { front: 6, flip: CARD.seconds };

export type CardFace = "front" | "back";
export const FACES: readonly CardFace[] = ["front", "back"];

export interface Sheet {
  width: number;
  height: number;
  x: number;
  y: number;
  wide: number;
  tall: number;
}

export function sheetOf(width: number, framed = true): Sheet {
  const height = Math.round((CARD.height * width) / CARD.width);
  const x = Math.round(width * (framed ? MAT : SWING));
  const wide = width - x * 2;
  const y = Math.round((height - (CARD.height * wide) / CARD.width) / 2);
  return { width, height, x, y, wide, tall: height - y * 2 };
}

export interface CardSong {
  title: string;
  artist: string;
}

export interface CardText {
  aura: Aura;
  songs: readonly CardSong[];
}

export interface FontSource {
  load(font: string, text: string): Promise<ArrayLike<unknown>>;
}

export interface Face {
  size: number;
  italic?: boolean;
  weight?: number;
  spacing?: number;
}

export interface FrontLayout {
  number: Face;
  title: Face;
  titleLines: string[];
  middle: number;
  reach: number;
  radius: number;
  seal: number;
  titleTop: number;
  reading: Face;
  readingLines: string[];
  readingTop: number;
  leading: number;
  end: number;
  rule: number;
  row: number;
  thumb: number;
}

type Context = CanvasRenderingContext2D;

const FAMILY = '"Libre Caslon Condensed"';
const FONT_TIMEOUT_MS = 6000;
export const MARGIN = 72;
export const INNER = CARD.width - MARGIN * 2;
export const CROWN = 104;
export const FOOT = 1804;

const TITLE_WIDTH = 920;
const READING_WIDTH = 870;
const NUMBER = { size: 731, width: 765 };
export const TITLE_LEADING = 1.05;
const HALO = 1.5;

export const INDEX: Face = { size: 32, weight: 500, spacing: 0.2 };
export const MARK: Face = { size: 68, italic: true, spacing: -0.02 };
export const SEAL: Face = { size: 104, italic: true, spacing: -0.02 };
export const NUMERAL: Face = { size: 40, weight: 500, spacing: 0.2 };

export const fontOf = ({ size, italic, weight = 400 }: Face) => `${italic ? "italic" : "normal"} ${weight} ${size}px ${FAMILY}, Georgia, serif`;

export const sentencesOf = (reading: string) => (reading.match(/[^.]+\./g) ?? [reading]).map((sentence) => sentence.trim());


export function cardTexts({ aura, songs }: CardText): { roman: string; medium: string; italic: string } {
  const { number, archetype, reading } = aura.symbols;
  const { numeral } = plateOf(aura);
  return {
    roman: [number, archetype, ...songs.map(({ title }) => title), COLOPHON, "…"].join(" "),
    medium: `${numeral} 01 02 03`,
    italic: [reading, ...songs.map(({ artist }) => artist), "aura…"].join(" "),
  };
}

export async function loadCardFonts(input: CardText, fonts: FontSource = document.fonts, timeout = FONT_TIMEOUT_MS): Promise<boolean> {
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

export const measure = (ctx: Context, text: string, face: Face) => {
  ctx.font = fontOf(face);
  return ctx.measureText(text).width + face.size * (face.spacing ?? 0) * Math.max(0, [...text].length - 1);
};

type Pen = (letter: string, x: number, y: number, index: number) => void;

export function write(ctx: Context, text: string, x: number, y: number, face: Face, align: "left" | "center" | "right" = "left", pen: Pen = (letter, left, top) => ctx.fillText(letter, left, top)): number {
  const width = measure(ctx, text, face);
  const start = align === "left" ? x : align === "right" ? x - width : x - width / 2;
  const gap = face.size * (face.spacing ?? 0);
  ctx.textAlign = "left";
  if (!gap) {
    pen(text, start, y, 0);
    return width;
  }
  let before = "";
  [...text].forEach((letter, i) => {
    pen(letter, start + ctx.measureText(before + letter).width - ctx.measureText(letter).width + gap * i, y, i);
    before += letter;
  });
  return width;
}

export function wrap(ctx: Context, text: string, face: Face, limit: number): string[] {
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

export function shorten(ctx: Context, text: string, face: Face, limit: number): string {
  if (measure(ctx, text, face) <= limit) return text;
  const letters = [...text];
  while (letters.length > 1 && measure(ctx, `${letters.join("").trimEnd()}…`, face) > limit) letters.pop();
  return `${letters.join("").trimEnd()}…`;
}


const ROWS = [
  { thumb: 152, gap: 0 },
  { thumb: 116, gap: 18 },
  { thumb: 100, gap: 16 },
];

export function layoutFront(ctx: Context, { symbols: { number, archetype, reading } }: Aura, songs: number): FrontLayout {
  const { thumb, gap: between } = ROWS[Math.max(1, Math.min(ROWS.length, songs)) - 1];
  const row = thumb + between;
  const rule = FOOT - 90 - (row * songs - between) - 36;
  const top = CROWN;
  const bottom = rule - 56;
  for (let shrink = 1; ; shrink -= 0.02) {
    const numeral: Face = { size: NUMBER.size * shrink, spacing: -0.055 };
    numeral.size *= Math.min(1, (NUMBER.width * shrink) / measure(ctx, number, numeral));
    const title: Face = { size: 138 * Math.max(0.72, shrink), spacing: -0.02 };
    if (wrap(ctx, archetype, title, TITLE_WIDTH).length > 1) title.size *= 0.96;
    const verse: Face = { size: Math.round([53, 51, 50][Math.min(songs, 3) - 1] * Math.max(0.84, shrink)), italic: true };
    const titleLines = wrap(ctx, archetype, title, TITLE_WIDTH);
    const readingLines = sentencesOf(reading).flatMap((sentence) => wrap(ctx, sentence, verse, READING_WIDTH));
    ctx.font = fontOf(numeral);
    const box = ctx.measureText(number);
    const reach = (box.actualBoundingBoxAscent + box.actualBoundingBoxDescent) / 2;
    const leading = verse.size * 1.34;
    const titleHeight = titleLines.length * title.size * TITLE_LEADING;
    const readingHeight = readingLines.length * leading;
    const gaps = { head: 74 * shrink, seal: 146 * Math.max(0.8, shrink), verse: 34 };
    const total = gaps.head + reach * 2 + gaps.seal + titleHeight + gaps.verse + readingHeight;
    if (total > bottom - top && shrink > 0.5) continue;
    const spare = Math.max(0, bottom - top - total);
    const middle = top + gaps.head + spare * 0.36 + reach;
    const sealSpace = gaps.seal + spare * 0.12;
    const titleTop = middle + reach + sealSpace;
    const readingTop = titleTop + titleHeight + gaps.verse + spare * 0.06;
    return { number: numeral, title, titleLines, middle, reach, radius: Math.min(middle - top - 4, reach * HALO), seal: middle + reach + sealSpace / 2, titleTop, reading: verse, readingLines, readingTop, leading, end: readingTop + readingHeight, rule, row, thumb };
  }
}
