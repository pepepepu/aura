import type { Aura } from "../core/aura";
import { CARD, createCardRenderer, loadCardFonts, type CardRenderer } from "../core/cardRender";
import type { Song } from "../core/song";
import { coverPixels } from "./music";
import { videoFormat } from "./share";

const FRAME_RATE = 30;
const BITRATE = 12_000_000;
const PREVIEW_WIDTH = 540;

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
  still(): void;
  animate(): void;
  toPng(): Promise<Blob>;
  record(options: { signal: AbortSignal; onProgress: (progress: number) => void }): Promise<Blob>;
  dispose(): void;
}

export async function prepareCard(aura: Aura, songs: readonly Song[]): Promise<CardRenderer> {
  const [ready, covers] = await Promise.all([loadCardFonts({ aura, songs }), Promise.all(songs.map((song) => coverPixels(song.cover)))]);
  if (!ready) throw new Error("Fonte indisponível");
  return createCardRenderer({ aura, songs, covers });
}

export function createCardStage(canvas: HTMLCanvasElement, renderer: CardRenderer): CardStage {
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

  const still = () => {
    halt();
    size(CARD.width);
    renderer.draw(canvas);
  };

  return {
    still,
    animate() {
      halt();
      size(PREVIEW_WIDTH);
      const start = performance.now();
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick);
        renderer.draw(canvas, (Math.max(0, now - start) / 1000 / CARD.seconds) % 1);
      };
      frame = requestAnimationFrame(tick);
    },
    toPng() {
      still();
      return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Imagem indisponível"))), "image/png"));
    },
    record({ signal, onProgress }) {
      halt();
      const format = videoFormat();
      if (!format) return Promise.reject(new Error("Gravação indisponível"));
      size(CARD.width);
      renderer.draw(canvas, 0);
      return new Promise<Blob>((resolve, reject) => {
        const stream = canvas.captureStream(FRAME_RATE);
        const recorder = new MediaRecorder(stream, { mimeType: format.type, videoBitsPerSecond: BITRATE });
        const chunks: Blob[] = [];
        let done = false;
        const release = () => {
          halt();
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
        const tick = (now: number) => {
          const progress = Math.min(1, Math.max(0, now - start) / 1000 / CARD.seconds);
          renderer.draw(canvas, progress);
          if (progress - told >= 0.02) onProgress((told = progress));
          if (progress < 1) frame = requestAnimationFrame(tick);
          else if (recorder.state !== "inactive") recorder.stop();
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
