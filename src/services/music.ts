import type { Album, Song } from "../core/song";
import { buildAlbumDna } from "../core/album";
import { analyzeSamples, toMono, type SoundProfile } from "../core/analysis";
import { paletteFromPixels, type Palette } from "../core/palette";
import { parseLrc, sectionsFromLyrics, fallbackSections } from "../core/lyrics";
import { buildDna, type Dna } from "../core/dna";

const REQUEST_TIMEOUT_MS = 10_000;
const COVER_TIMEOUT_MS = 8_000;
const PREVIEW_TIMEOUT_MS = 15_000;
const ALBUM_TIMEOUT_MS = 60_000;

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

function requestJson<T>(url: string, failure: string, signal?: AbortSignal): Promise<T> {
  return request(
    url,
    async (response) => {
      if (!response.ok) throw new Error(failure);
      return (await response.json()) as T;
    },
    REQUEST_TIMEOUT_MS,
    signal,
  );
}

export async function searchSongs(query: string, signal?: AbortSignal): Promise<Song[]> {
  const data = await requestJson<{ songs: Song[] }>(`/api/songs?q=${encodeURIComponent(query)}`, "Falha na busca", signal);
  return data.songs;
}

export async function getSong(id: string): Promise<Song | null> {
  const data = await requestJson<{ songs: Song[] }>(`/api/songs?ids=${encodeURIComponent(id)}`, "Falha ao carregar a música");
  return data.songs[0] ?? null;
}

export async function getAlbum(id: string): Promise<{ album: Album; songs: Song[] } | null> {
  const data = await requestJson<{ album: Album | null; songs: Song[] }>(`/api/songs?album=${encodeURIComponent(id)}`, "Falha ao carregar o álbum");
  return data.album && data.songs.length ? { album: data.album, songs: data.songs } : null;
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

function readPalette(cover: string): Promise<Palette> {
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
    img.onload = () =>
      settle(() => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 48;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return reject(new Error("Canvas indisponível"));
        ctx.drawImage(img, 0, 0, 48, 48);
        resolve(paletteFromPixels(ctx.getImageData(0, 0, 48, 48).data));
      });
    img.onerror = () => settle(() => reject(new Error("Capa indisponível")));
    img.src = `/api/cover?url=${encodeURIComponent(coverAt(cover, 100))}`;
  });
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

function currentPalette(song: CoverSource): Promise<Palette> {
  return paletteCache.get(song.id)?.job ?? loadPalette(song);
}

interface LyricsPayload {
  found: boolean;
  instrumental: boolean;
  duration: number | null;
  synced: string | null;
}

async function loadLyrics(song: Song): Promise<LyricsPayload | null> {
  const params = new URLSearchParams({
    track: song.title,
    artist: song.artist,
    album: song.album,
    duration: String(Math.round(song.durationMs / 1000)),
  });
  try {
    return await requestJson<LyricsPayload>(`/api/lyrics?${params}`, "Falha ao carregar a letra");
  } catch {
    return null;
  }
}

async function analyzePreview(url: string, onProgress: (p: number) => void, signal?: AbortSignal): Promise<SoundProfile | null> {
  try {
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
    const ctx = new OfflineAudioContext(1, rate, rate);
    const decoded = await ctx.decodeAudioData(buffer);
    const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i));
    return await analyzeSamples(toMono(channels), decoded.sampleRate, onProgress);
  } catch (error) {
    console.warn("Não foi possível analisar a prévia", error);
    return null;
  }
}

export async function forgeDna(song: Song, onProgress: (p: number) => void = () => {}): Promise<Dna> {
  const [palette, lyrics, sound] = await Promise.all([
    currentPalette(song),
    loadLyrics(song),
    song.previewUrl ? analyzePreview(song.previewUrl, onProgress) : Promise.resolve(null),
  ]);
  const duration = lyrics?.duration || song.durationMs / 1000 || 210;
  const lines = lyrics?.synced ? parseLrc(lyrics.synced) : [];
  const sections = lines.length ? sectionsFromLyrics(lines, duration) : fallbackSections(duration);
  return buildDna({
    song: { id: song.id, title: song.title, artist: song.artist },
    duration,
    sound,
    sections,
    hasLyrics: lines.length > 0,
    palette,
  });
}

async function pool<T, R>(items: T[], limit: number, run: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await run(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export async function forgeAlbumDna(album: Album, songs: Song[], onTrack: (done: number, total: number) => void = () => {}): Promise<Dna> {
  const tracks = songs.slice(0, 40);
  let done = 0;
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), ALBUM_TIMEOUT_MS);
  const [palette, sounds] = await Promise.all([
    currentPalette({ id: `album-${album.id}`, cover: album.cover }),
    pool(tracks, 3, async (song) => {
      const sound = song.previewUrl ? await analyzePreview(song.previewUrl, () => {}, deadline.signal) : null;
      onTrack(++done, tracks.length);
      return sound;
    }),
  ]).finally(() => clearTimeout(timer));
  return buildAlbumDna({
    album: { id: album.id, title: album.title, artist: album.artist },
    tracks: tracks.map((song, i) => ({ title: song.title, duration: song.durationMs / 1000 || 200, sound: sounds[i] })),
    palette,
  });
}
