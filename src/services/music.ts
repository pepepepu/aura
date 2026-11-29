import type { Album, Song } from "../core/song";
import { buildAlbumDna } from "../core/album";
import { analyzeSamples, toMono, type SoundProfile } from "../core/analysis";
import { paletteFromPixels, type Palette } from "../core/palette";
import { parseLrc, sectionsFromLyrics, fallbackSections } from "../core/lyrics";
import { buildDna, type Dna } from "../core/dna";

export async function searchSongs(query: string, signal?: AbortSignal): Promise<Song[]> {
  const response = await fetch(`/api/songs?q=${encodeURIComponent(query)}`, { signal });
  if (!response.ok) throw new Error("Falha na busca");
  return ((await response.json()) as { songs: Song[] }).songs;
}

export async function getSong(id: string): Promise<Song | null> {
  const response = await fetch(`/api/songs?ids=${encodeURIComponent(id)}`);
  if (!response.ok) throw new Error("Falha ao carregar a música");
  return ((await response.json()) as { songs: Song[] }).songs[0] ?? null;
}

export async function getAlbum(id: string): Promise<{ album: Album; songs: Song[] } | null> {
  const response = await fetch(`/api/songs?album=${encodeURIComponent(id)}`);
  if (!response.ok) throw new Error("Falha ao carregar o álbum");
  const data = (await response.json()) as { album: Album | null; songs: Song[] };
  return data.album && data.songs.length ? { album: data.album, songs: data.songs } : null;
}

export function coverAt(cover: string, size: number): string {
  return cover.replace(/\/\d+x\d+bb\./, `/${size}x${size}bb.`);
}

const paletteCache = new Map<string, Promise<Palette>>();

/** Lê as cores da capa (pelo nosso domínio, para o canvas poder ler os pixels). */
export function loadPalette(song: { id: string; cover: string }): Promise<Palette> {
  const cached = paletteCache.get(song.id);
  if (cached) return cached;
  const job = new Promise<Palette>((resolve) => {
    const fallback = paletteFromPixels([]);
    if (!song.cover) return resolve(fallback);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 48;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return resolve(fallback);
      ctx.drawImage(img, 0, 0, 48, 48);
      resolve(paletteFromPixels(ctx.getImageData(0, 0, 48, 48).data));
    };
    img.onerror = () => resolve(fallback);
    img.src = `/api/cover?url=${encodeURIComponent(coverAt(song.cover, 100))}`;
  });
  paletteCache.set(song.id, job);
  return job;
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
    const response = await fetch(`/api/lyrics?${params}`);
    return response.ok ? ((await response.json()) as LyricsPayload) : null;
  } catch {
    return null;
  }
}

/** Baixa a prévia de 30 s e analisa no navegador. */
async function analyzePreview(url: string, onProgress: (p: number) => void): Promise<SoundProfile | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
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

/** Junta som, forma e cores no DNA. */
export async function forgeDna(song: Song, onProgress: (p: number) => void = () => {}): Promise<Dna> {
  const [palette, lyrics, sound] = await Promise.all([
    loadPalette(song),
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

/** Roda tarefas com no máximo `limit` ao mesmo tempo, mantendo a ordem. */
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

/** DNA do álbum: analisa a prévia de cada faixa (três por vez). */
export async function forgeAlbumDna(album: Album, songs: Song[], onTrack: (done: number, total: number) => void = () => {}): Promise<Dna> {
  const tracks = songs.slice(0, 40);
  let done = 0;
  const [palette, sounds] = await Promise.all([
    loadPalette({ id: `album-${album.id}`, cover: album.cover }),
    pool(tracks, 3, async (song) => {
      const sound = song.previewUrl ? await analyzePreview(song.previewUrl, () => {}) : null;
      onTrack(++done, tracks.length);
      return sound;
    }),
  ]);
  return buildAlbumDna({
    album: { id: album.id, title: album.title, artist: album.artist },
    tracks: tracks.map((song, i) => ({ title: song.title, duration: song.durationMs / 1000 || 200, sound: sounds[i] })),
    palette,
  });
}
