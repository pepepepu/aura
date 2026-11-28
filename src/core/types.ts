/** Música no formato interno do Aura (igual ao retornado por /api/songs). */
export interface Song {
  id: string;
  title: string;
  artist: string;
  album: string;
  cover: string;
  genre: string;
  previewUrl: string | null;
}

/** Uma pessoa na compatibilidade: nome e as cores de cada música escolhida. */
export interface PersonAuraInput {
  name: string;
  songs: Song[];
  /** Paleta extraída da capa de cada música, na mesma ordem de `songs`. */
  palettes: string[][];
}
