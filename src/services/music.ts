import type { Song } from "../core/types";
import { extractColorPalette } from "../utils/color_functions/extractColorPalette";

/** Busca músicas por texto (nome, artista ou os dois). */
export async function searchSongs(query: string, signal?: AbortSignal): Promise<Song[]> {
  const response = await fetch(`/api/songs?q=${encodeURIComponent(query)}`, { signal });
  if (!response.ok) throw new Error("Falha na busca de músicas");
  const data = (await response.json()) as { songs: Song[] };
  return data.songs;
}

/** Busca músicas pelos ids, na mesma ordem. */
export async function getSongsByIds(ids: string[]): Promise<Song[]> {
  if (ids.length === 0) return [];
  const response = await fetch(`/api/songs?ids=${ids.join(",")}`);
  if (!response.ok) throw new Error("Falha ao carregar as músicas");
  const data = (await response.json()) as { songs: Song[] };
  return data.songs;
}

/** Capa servida pelo nosso domínio, para o canvas conseguir ler as cores. */
export function coverProxyUrl(cover: string): string {
  return `/api/cover?url=${encodeURIComponent(cover)}`;
}

/** Miniatura leve da capa, só para exibir em listas. */
export function coverThumb(cover: string, size = 100): string {
  return cover.replace(/\/\d+x\d+bb\./, `/${size}x${size}bb.`);
}

/**
 * Paleta de uma música: a cor predominante da capa primeiro,
 * seguida das cores de aura extraídas pelo algoritmo do Aura.
 */
export async function getSongPalette(song: Song): Promise<string[]> {
  if (!song.cover) return [];
  try {
    const palette = await extractColorPalette(coverProxyUrl(song.cover));
    return [palette.background, ...palette.auraColors];
  } catch (error) {
    console.warn(`Não foi possível ler as cores de "${song.title}"`, error);
    return [];
  }
}
