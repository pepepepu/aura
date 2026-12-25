import type { Aura } from "../core/aura";
import { CARD, loadCardFonts, VIDEO_SECONDS, type CardFace, type VideoMode } from "../core/cardLayout";
import { createCardRenderer, STILL_PROGRESS, type CardRenderer } from "../core/cardRender";
import type { Song } from "../core/song";
import { coverPixels } from "./music";
import { videoFormat } from "./share";

const FRAME_RATE = 30;
const BITRATE = 12_000_000;
const PREVIEW_WIDTH = 720;
const PREVIEW = { framed: false };
const FILE = { framed: true };
const TAIL_MS = 80;
const FRAME_GAP_MS = 1000 / FRAME_RATE - 5;
export const TURN_SECONDS = 1.1;

const watchers = new Set<() => void>();
let filming = false;

function film(active: boolean): void {
  filming = active;
  for (const watcher of watchers) watcher();
}

export const isFilming = () => filming;

export function watchFilming(watcher: () => void): () => void {
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}

export interface CardStage {
  show(face: CardFace, still: boolean): void;
  turn(to: CardFace): void;
  rehearse(mode: VideoMode, still: boolean): void;
  toPng(face: CardFace): Promise<Blob>;
  record(options: { mode: VideoMode; signal: AbortSignal; onProgress: (progress: number) => void }): Promise<Blob>;
  dispose(): void;
}

export async function prepareCard(aura: Aura, songs: readonly Song[], hues?: readonly string[]): Promise<CardRenderer> {
  const [ready, covers] = await Promise.all([loadCardFonts({ aura, songs }), Promise.all(songs.map((song) => coverPixels(song.cover)))]);
  if (!ready) throw new Error("Fonte indisponível");
  return createCardRenderer({ aura, songs, covers, hues });
}

export function createCardStage(canvas: HTMLCanvasElement, renderer: CardRenderer): CardStage {
  const born = performance.now();
  let frame = 0;

  const size = (width: number) => {
    if (canvas.width === width) return;
    canvas.width = width;
    canvas.height = Math.round((width * CARD.height) / CARD.width);
  };

  const halt = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const loop = (seconds: number, paint: (progress: number) => void) => {
    const start = performance.now();
    let last = -Infinity;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_GAP_MS) return;
      last = now;
      paint((Math.max(0, now - start) / 1000 / seconds) % 1);
    };
    frame = requestAnimationFrame(tick);
  };

  const flowing = () => ((performance.now() - born) / 1000 / CARD.seconds) % 1;

  const show = (face: CardFace, still: boolean) => {
    halt();
    size(PREVIEW_WIDTH);
    renderer.drawFace(canvas, face, still ? null : flowing(), PREVIEW);
    if (!still) loop(CARD.seconds, () => renderer.drawFace(canvas, face, flowing(), PREVIEW));
  };

  return {
    show,
    turn(to) {
      halt();
      size(PREVIEW_WIDTH);
      const start = performance.now();
      const tick = (now: number) => {
        const amount = Math.max(0, now - start) / 1000 / TURN_SECONDS;
        if (amount >= 1) return show(to, false);
        frame = requestAnimationFrame(tick);
        renderer.drawTurn(canvas, to, amount, flowing(), PREVIEW);
      };
      frame = requestAnimationFrame(tick);
    },
    rehearse(mode, still) {
      halt();
      size(PREVIEW_WIDTH);
      renderer.drawScene(canvas, still ? STILL_PROGRESS : 0, { mode, ...PREVIEW });
      if (!still) loop(VIDEO_SECONDS[mode], (progress) => renderer.drawScene(canvas, progress, { mode, ...PREVIEW }));
    },
    toPng(face) {
      const sheet = document.createElement("canvas");
      sheet.width = CARD.width;
      sheet.height = CARD.height;
      renderer.drawFace(sheet, face, null, FILE);
      return new Promise((resolve, reject) =>
        sheet.toBlob((blob) => {
          sheet.width = sheet.height = 0;
          if (blob) resolve(blob);
          else reject(new Error("Imagem indisponível"));
        }, "image/png"),
      );
    },
    record({ mode, signal, onProgress }) {
      halt();
      const format = videoFormat();
      if (!format) return Promise.reject(new Error("Gravação indisponível"));
      size(CARD.width);
      renderer.drawScene(canvas, 0, { mode, ...FILE });
      return new Promise<Blob>((resolve, reject) => {
        const stream = canvas.captureStream(FRAME_RATE);
        const recorder = new MediaRecorder(stream, { mimeType: format.type, videoBitsPerSecond: BITRATE });
        const chunks: Blob[] = [];
        let done = false;
        let tail: ReturnType<typeof setTimeout> | undefined;
        const release = () => {
          halt();
          clearTimeout(tail);
          film(false);
          for (const track of stream.getTracks()) track.stop();
          signal.removeEventListener("abort", fail);
          document.removeEventListener("visibilitychange", hide);
        };
        const fail = () => {
          if (done) return;
          done = true;
          recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
          if (recorder.state !== "inactive") recorder.stop();
          release();
          reject(new DOMException("Gravação interrompida", "AbortError"));
        };
        const hide = () => {
          if (document.hidden) fail();
        };
        recorder.ondataavailable = ({ data }) => {
          if (data.size) chunks.push(data);
        };
        recorder.onerror = fail;
        recorder.onstop = () => {
          if (done) return;
          done = true;
          release();
          if (chunks.length) resolve(new Blob(chunks, { type: format.type.split(";")[0] }));
          else reject(new Error("Gravação vazia"));
        };
        signal.addEventListener("abort", fail, { once: true });
        document.addEventListener("visibilitychange", hide);
        recorder.start();
        film(true);
        const start = performance.now();
        let told = 0;
        let last = -Infinity;
        const tick = (now: number) => {
          const progress = Math.min(1, Math.max(0, now - start) / 1000 / VIDEO_SECONDS[mode]);
          if (progress < 1) frame = requestAnimationFrame(tick);
          if (now - last < FRAME_GAP_MS && progress < 1) return;
          last = now;
          renderer.drawScene(canvas, progress, { mode, ...FILE });
          if (progress - told >= 0.02) onProgress((told = progress));
          if (progress === 1) tail = setTimeout(() => recorder.state !== "inactive" && recorder.stop(), TAIL_MS);
        };
        frame = requestAnimationFrame(tick);
      });
    },
    dispose() {
      halt();
      canvas.width = canvas.height = 0;
    },
  };
}
