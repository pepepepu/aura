import type { Dna } from "../core/dna";
import { drawCode, drawCore, drawDna } from "../core/render";

const FONT = '"Instrument Serif", Georgia, serif';

export function dnaPath(dna: Pick<Dna, "kind" | "song">): string {
  return `/${dna.kind === "album" ? "album" : "dna"}/${dna.song.id}`;
}

export function dnaLink(dna: Pick<Dna, "kind" | "song">): string {
  return `${window.location.origin}${dnaPath(dna)}`;
}

function slug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export function fileBase(dna: Dna): string {
  return `aura-${slug(dna.song.title)}-${slug(dna.song.artist)}`;
}

async function ensureFont(): Promise<void> {
  try {
    await Promise.all([document.fonts.load(`80px ${FONT}`), document.fonts.load(`italic 80px ${FONT}`)]);
  } catch {
    /* segue com a fonte de reserva */
  }
}

/** Quebra o texto em até `maxLines` linhas que caibam na largura. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= width || !line) line = test;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > width && last.length > 1) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last.trimEnd()}…`;
    return kept;
  }
  return lines;
}

/** Ajusta o tamanho da fonte para o título caber em no máximo duas linhas. */
function fitTitle(ctx: CanvasRenderingContext2D, text: string, width: number, start: number, min: number): { size: number; lines: string[] } {
  for (let size = start; size >= min; size -= 4) {
    ctx.font = `${size}px ${FONT}`;
    const lines = wrap(ctx, text, width, 3);
    if (lines.length <= 2) return { size, lines };
  }
  ctx.font = `${min}px ${FONT}`;
  return { size: min, lines: wrap(ctx, text, width, 2) };
}

type Layout = "story" | "poster";

interface Canvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
}

function makeCanvas(layout: Layout, scale = 1): Canvas {
  const width = (layout === "story" ? 1080 : 2400) * scale;
  const height = (layout === "story" ? 1920 : 3000) * scale;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  return { canvas, ctx, width, height };
}

function geometry(layout: Layout, width: number, height: number) {
  if (layout === "story") return { cx: width / 2, cy: height * 0.53, radius: width * 0.405 };
  return { cx: width / 2, cy: 1130, radius: 860 };
}

/** Textos ao redor do desenho. `alpha` permite a entrada suave no vídeo. */
function drawText(c: Canvas, dna: Dna, layout: Layout, alpha = 1): void {
  if (layout === "poster") return drawPosterText(c, dna);
  const { ctx, width, height } = c;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = dna.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const margin = 90;
  const inner = width - margin * 2;

  ctx.font = `italic 40px ${FONT}`;
  ctx.fillText(dna.kind === "album" ? "aura · o DNA do álbum" : "aura · o DNA da música", margin, 150);
  const title = fitTitle(ctx, dna.song.title, inner, 112, 64);
  ctx.font = `${title.size}px ${FONT}`;
  title.lines.forEach((line, i) => ctx.fillText(line, margin, 290 + i * title.size * 0.98));
  ctx.font = `italic 54px ${FONT}`;
  ctx.fillText(wrap(ctx, dna.song.artist, inner, 1)[0], margin, 290 + title.lines.length * title.size * 0.98 + 10);

  const colW = inner / dna.readings.length;
  dna.readings.forEach((reading, i) => {
    const x = margin + colW * i;
    ctx.font = `italic 30px ${FONT}`;
    ctx.fillText(reading.label, x, height - 250);
    ctx.font = `40px ${FONT}`;
    wrap(ctx, reading.value, colW - 16, 2).forEach((line, j) => ctx.fillText(line, x, height - 202 + j * 40));
  });

  ctx.font = `28px ${FONT}`;
  ctx.fillText(dnaLink(dna).replace(/^https?:\/\//, ""), margin, height - 90);
  ctx.restore();
}

/** Pôster 4:5 (2400 × 3000): desenho em cima, nome e leituras embaixo. */
function drawPosterText(c: Canvas, dna: Dna): void {
  const { ctx, width, height } = c;
  ctx.save();
  ctx.fillStyle = dna.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const margin = 200;
  const inner = width - margin * 2;

  const title = fitTitle(ctx, dna.song.title, inner, 190, 110);
  ctx.font = `${title.size}px ${FONT}`;
  title.lines.forEach((line, i) => ctx.fillText(line, width / 2, 2250 + i * title.size * 0.98));
  const afterTitle = 2250 + (title.lines.length - 1) * title.size * 0.98;
  ctx.font = `italic 100px ${FONT}`;
  ctx.fillText(wrap(ctx, dna.song.artist, inner, 1)[0], width / 2, afterTitle + 135);

  const colW = inner / dna.readings.length;
  dna.readings.forEach((reading, i) => {
    const x = margin + colW * i + colW / 2;
    ctx.font = `italic 58px ${FONT}`;
    ctx.fillText(reading.label, x, 2720);
    ctx.font = `80px ${FONT}`;
    ctx.fillText(wrap(ctx, reading.value, colW - 30, 1)[0], x, 2810);
  });

  ctx.font = `52px ${FONT}`;
  ctx.fillText(dnaLink(dna).replace(/^https?:\/\//, ""), width / 2, height - 70);
  ctx.restore();
}

async function renderStill(dna: Dna, layout: Layout): Promise<Blob> {
  await ensureFont();
  const c = makeCanvas(layout);
  c.ctx.fillStyle = dna.background;
  c.ctx.fillRect(0, 0, c.width, c.height);
  const frame = geometry(layout, c.width, c.height);
  drawCore(c.ctx, dna, frame);
  drawDna(c.ctx, dna, frame, 1);
  drawCode(c.ctx, dna, frame, 1);
  drawText(c, dna, layout);
  return new Promise((resolve, reject) => c.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"));
}

export const storyImage = (dna: Dna) => renderStill(dna, "story");
export const posterImage = (dna: Dna) => renderStill(dna, "poster");

function videoMime(): { mime: string; ext: string } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const options = [
    { mime: "video/mp4;codecs=avc1.42E01E", ext: "mp4" },
    { mime: "video/mp4", ext: "mp4" },
    { mime: "video/webm;codecs=vp9", ext: "webm" },
    { mime: "video/webm", ext: "webm" },
  ];
  return options.find((o) => MediaRecorder.isTypeSupported(o.mime)) ?? null;
}

export const canRecordVideo = () => Boolean(videoMime()) && typeof HTMLCanvasElement.prototype.captureStream === "function";

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Vídeo vertical de ~9 s: o DNA nascendo do centro, sem o áudio da música
 * (direitos autorais). No Instagram, a pessoa adiciona a música pelo adesivo.
 */
export async function storyVideo(dna: Dna, onProgress: (p: number) => void): Promise<{ blob: Blob; ext: string }> {
  const format = videoMime();
  if (!format) throw new Error("Gravação de vídeo indisponível neste navegador");
  await ensureFont();

  const c = makeCanvas("story");
  const cache = makeCanvas("story");
  const frame = geometry("story", c.width, c.height);
  const stream = c.canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: format.mime, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: format.mime.split(";")[0] }));
  });

  const TOTAL = 9;
  const FORM_START = 0.8;
  const FORM_END = 7;
  let drawnRings = 0;
  recorder.start(250);
  const start = performance.now();

  await new Promise<void>((resolve) => {
    const tick = () => {
      const t = (performance.now() - start) / 1000;
      const formT = Math.max(0, Math.min(1, (t - FORM_START) / (FORM_END - FORM_START)));
      const progress = easeInOut(formT);
      const total = dna.rings.length;
      const complete = Math.floor(progress * total);
      if (complete > drawnRings) {
        drawDna(cache.ctx, dna, frame, complete / total, drawnRings);
        drawnRings = complete;
      }
      const { ctx } = c;
      ctx.fillStyle = dna.background;
      ctx.fillRect(0, 0, c.width, c.height);
      const coreScale = Math.min(1, t / FORM_START) ** 0.5;
      drawCore(ctx, dna, frame, coreScale);
      ctx.drawImage(cache.canvas, 0, 0);
      drawDna(ctx, dna, frame, progress, complete);
      drawCode(ctx, dna, frame, Math.max(0, Math.min(1, (t - FORM_END) / 1)));
      drawText(c, dna, "story", Math.min(1, Math.max(0, (t - 0.2) / 1.2)));
      onProgress(Math.min(1, t / TOTAL));
      if (t < TOTAL) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });

  recorder.stop();
  stream.getTracks().forEach((track) => track.stop());
  return { blob: await done, ext: format.ext };
}

/** No celular abre o menu de compartilhar com o arquivo; no computador, baixa. */
export async function shareFile(blob: Blob, name: string, title: string): Promise<"shared" | "downloaded"> {
  const file = new File([blob], name, { type: blob.type });
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (coarse && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return "shared";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}

export async function shareLink(dna: Dna): Promise<"shared" | "copied"> {
  const url = dnaLink(dna);
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (coarse && navigator.share) {
    try {
      await navigator.share({ url, title: `${dna.song.title} · aura` });
      return "shared";
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return "shared";
    }
  }
  await navigator.clipboard.writeText(url);
  return "copied";
}
