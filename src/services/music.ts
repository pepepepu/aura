import type { LyricsPayload, Song } from "../core/song";
import { analyzeSamples, toMono, type SoundProfile } from "../core/analysis";
import { paletteFromPixels, type Palette } from "../core/palette";

const REQUEST_TIMEOUT_MS = 10_000;
const COVER_TIMEOUT_MS = 8_000;
const PREVIEW_TIMEOUT_MS = 10_000;
const LYRICS_TIMEOUT_MS = 4_000;
const DEFAULT_DURATION = 210;

async function request<T>(url: string, read: (response: Response) => Promise<T>, timeout: number, signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted();
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeout);
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    return await read(await fetch(url, { signal: controller.signal }));
  } catch (error) {
    if (timedOut && !signal?.aborted) throw new DOMException("Tempo de resposta esgotado", "TimeoutError");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

function requestJson<T>(url: string, failure: string, signal?: AbortSignal, timeout = REQUEST_TIMEOUT_MS): Promise<T> {
  return request(
    url,
    async (response) => {
      if (!response.ok) throw new Error(failure);
      return (await response.json()) as T;
    },
    timeout,
    signal,
  );
}

export async function searchSongs(query: string, signal?: AbortSignal): Promise<Song[]> {
  const data = await requestJson<{ songs: Song[] }>(`/api/songs?q=${encodeURIComponent(query)}`, "Falha na busca", signal);
  return data.songs;
}

export async function getSongs(ids: readonly string[], signal?: AbortSignal): Promise<(Song | null)[]> {
  const data = await requestJson<{ songs: Song[] }>(`/api/songs?ids=${ids.map(encodeURIComponent).join(",")}`, "Falha ao carregar a música", signal);
  return ids.map((id) => data.songs.find((song) => song.id === id) ?? null);
}

export function coverAt(cover: string, size: number): string {
  return cover.replace(/\/\d+x\d+bb\./, `/${size}x${size}bb.`);
}

interface PaletteEntry {
  job: Promise<Palette>;
  failed: boolean;
}

interface CoverSource {
  id: string;
  cover: string;
}

const paletteCache = new Map<string, PaletteEntry>();

function loadCover(cover: string, size: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const settle = (finish: () => void) => {
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      finish();
    };
    const timer = setTimeout(() => {
      settle(() => reject(new DOMException("Tempo de resposta esgotado", "TimeoutError")));
      img.src = "";
    }, COVER_TIMEOUT_MS);
    img.crossOrigin = "anonymous";
    img.onload = () => settle(() => resolve(img));
    img.onerror = () => settle(() => reject(new Error("Capa indisponível")));
    img.src = `/api/cover?url=${encodeURIComponent(coverAt(cover, size))}`;
  });
}

async function readCover(cover: string, size: number, pixels: number): Promise<ImageData> {
  const img = await loadCover(cover, size);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = pixels;
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas indisponível");
    ctx.drawImage(img, 0, 0, pixels, pixels);
    return ctx.getImageData(0, 0, pixels, pixels);
  } finally {
    canvas.width = canvas.height = 0;
  }
}

const readPalette = async (cover: string) => paletteFromPixels((await readCover(cover, 100, 48)).data);

export async function coverPixels(cover: string): Promise<ImageData | null> {
  if (!cover) return null;
  try {
    return await readCover(cover, 300, 224);
  } catch {
    return null;
  }
}

export function loadPalette(song: CoverSource): Promise<Palette> {
  const cached = paletteCache.get(song.id);
  if (cached && !cached.failed) return cached.job;
  const entry: PaletteEntry = { job: Promise.resolve(paletteFromPixels([])), failed: false };
  if (song.cover) {
    entry.job = readPalette(song.cover).catch(() => {
      entry.failed = true;
      return paletteFromPixels([]);
    });
  }
  paletteCache.set(song.id, entry);
  return entry.job;
}

export async function measureSong(song: Song, signal?: AbortSignal): Promise<number> {
  if (song.durationMs > 0) return song.durationMs / 1000;
  const params = new URLSearchParams({ track: song.title, artist: song.artist, album: song.album });
  try {
    const lyrics = await requestJson<LyricsPayload>(`/api/lyrics?${params}`, "Falha ao carregar a letra", signal, LYRICS_TIMEOUT_MS);
    return lyrics.duration || DEFAULT_DURATION;
  } catch {
    return DEFAULT_DURATION;
  }
}

async function analyzePreview(url: string, signal?: AbortSignal): Promise<SoundProfile> {
  const buffer = await request(
    url,
    async (response) => {
      if (!response.ok) throw new Error("Prévia indisponível");
      return response.arrayBuffer();
    },
    PREVIEW_TIMEOUT_MS,
    signal,
  );
  const rate = 22050;
  const context = new OfflineAudioContext(1, rate, rate);
  const decoded = await context.decodeAudioData(buffer);
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i));
  signal?.throwIfAborted();
  return analyzeSamples(toMono(channels), decoded.sampleRate);
}

const MAX_SOUNDS = 24;
const sounds = new Map<string, SoundProfile>();

export async function hearSong(song: Pick<Song, "id" | "previewUrl">, signal?: AbortSignal): Promise<SoundProfile | null> {
  if (!song.previewUrl) return null;
  const known = sounds.get(song.id);
  if (known) return known;
  try {
    const sound = await analyzePreview(song.previewUrl, signal);
    sounds.set(song.id, sound);
    if (sounds.size > MAX_SOUNDS) sounds.delete(sounds.keys().next().value!);
    return sound;
  } catch {
    return null;
  }
}
