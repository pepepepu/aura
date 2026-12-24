import type { Aura } from "./aura";
import { plateOf } from "./plate";

export const CARD = { width: 1080, height: 1920, seconds: 9.4 };
export const CARD_SAFE = { top: 134, bottom: 134 };
export const COLOPHON = "aaauraaa.vercel.app";

export type CardFace = "front" | "back";
export const FACES: readonly CardFace[] = ["front", "back"];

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
export const MARGIN = 84;
export const INNER = CARD.width - MARGIN * 2;
export const CROWN = 128;
export const FOOT = 1776;

export const TITLE_LEADING = 1.05;

export const INDEX: Face = { size: 28, weight: 500, spacing: 0.2 };
export const MARK: Face = { size: 64, italic: true, spacing: -0.02 };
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
  { thumb: 136, gap: 0 },
  { thumb: 104, gap: 16 },
  { thumb: 88, gap: 14 },
];

export function layoutFront(ctx: Context, { symbols: { number, archetype, reading } }: Aura, songs: number): FrontLayout {
  const { thumb, gap: between } = ROWS[Math.max(1, Math.min(ROWS.length, songs)) - 1];
  const row = thumb + between;
  const rule = FOOT - 84 - (row * songs - between) - 34;
  const top = CROWN;
  const bottom = rule - 56;
  for (let shrink = 1; ; shrink -= 0.02) {
    const numeral: Face = { size: (number.length > 3 ? 680 : 940) * shrink, spacing: -0.055 };
    const title: Face = { size: 146 * Math.max(0.72, shrink), spacing: -0.02 };
    const verse: Face = { size: Math.round((songs > 2 ? 64 : 70) * Math.max(0.84, shrink)), italic: true };
    const titleLines = wrap(ctx, archetype, title, INNER);
    const readingLines = sentencesOf(reading).flatMap((sentence) => wrap(ctx, sentence, verse, INNER - 40));
    ctx.font = fontOf(numeral);
    const box = ctx.measureText(number);
    const reach = (box.actualBoundingBoxAscent + box.actualBoundingBoxDescent) / 2;
    const leading = verse.size * 1.2;
    const titleHeight = titleLines.length * title.size * TITLE_LEADING;
    const readingHeight = readingLines.length * leading;
    const gaps = { head: 74 * shrink, seal: 146 * Math.max(0.8, shrink), verse: 26 };
    const total = gaps.head + reach * 2 + gaps.seal + titleHeight + gaps.verse + readingHeight;
    if ((total > bottom - top || measure(ctx, number, numeral) > INNER) && shrink > 0.5) continue;
    const spare = Math.max(0, bottom - top - total);
    const middle = top + gaps.head + spare * 0.4 + reach;
    const sealSpace = gaps.seal + spare * 0.16;
    const titleTop = middle + reach + sealSpace;
    const readingTop = titleTop + titleHeight + gaps.verse + spare * 0.1;
    return { number: numeral, title, titleLines, middle, reach, radius: Math.min(middle - top - 4, 540), seal: middle + reach + sealSpace / 2, titleTop, reading: verse, readingLines, readingTop, leading, end: readingTop + readingHeight, rule, row, thumb };
  }
}
