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

export type SongTitle = Pick<Song, "id" | "title" | "artist">;

export interface Album {
  id: string;
  title: string;
  artist: string;
  cover: string;
}

export interface LyricsPayload {
  found: boolean;
  instrumental: boolean;
  duration: number | null;
  synced: string | null;
}
