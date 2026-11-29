/** Música como o Aura recebe de /api/songs (mesmo formato de api/songs.ts). */
export interface Song {
  id: string;
  title: string;
  artist: string;
  album: string;
  cover: string;
  genre: string;
  previewUrl: string | null;
  durationMs: number;
  albumId?: string | null;
  track?: number;
  disc?: number;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  cover: string;
}
