import type { Song } from "../core/song";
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

export function coverAt(cover: string, size: number): string {
  return cover.replace(/\/\d+x\d+bb\./, `/${size}x${size}bb.`);
}

const paletteCache = new Map<string, Promise<Palette>>();

/** Lê as cores da capa (pelo nosso domínio, para o canvas poder ler os pixels). */
export function loadPalette(song: Song): Promise<Palette> {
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
