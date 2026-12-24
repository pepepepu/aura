import type { VercelRequest, VercelResponse } from "@vercel/node";

export interface Song {
  id: string;
  title: string;
  artist: string;
  album: string;
  cover: string;
  genre: string;
  previewUrl: string | null;
  durationMs: number;
  albumId: string | null;
  track: number;
  disc: number;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  cover: string;
}

export interface ItunesTrack {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
  collectionId?: number;
  trackNumber?: number;
  discNumber?: number;
  artworkUrl60?: string;
}

const ITUNES_BASE = "https://itunes.apple.com";
const COUNTRY = "BR";
const MAX_IDS = 10;
const TIMEOUT_MS = 6000;

const bigCover = (url?: string) => (url ?? "").replace(/\/\d+x\d+bb\./, "/600x600bb.");

export function mapItunesAlbum(record: ItunesTrack & { collectionName?: string }): Album | null {
  if (record.wrapperType !== "collection" || !record.collectionId) return null;
  return {
    id: String(record.collectionId),
    title: record.collectionName ?? "",
    artist: record.artistName ?? "",
    cover: bigCover(record.artworkUrl100),
  };
}

export function mapItunesTrack(track: ItunesTrack): Song | null {
  if (track.kind !== "song" || !track.trackId || !track.trackName) return null;

  return {
    id: String(track.trackId),
    title: track.trackName,
    artist: track.artistName ?? "",
    album: track.collectionName ?? "",
    cover: (track.artworkUrl100 ?? "").replace(/\/\d+x\d+bb\./, "/600x600bb."),
    genre: track.primaryGenreName ?? "",
    previewUrl: track.previewUrl ?? null,
    durationMs: track.trackTimeMillis ?? 0,
    albumId: track.collectionId ? String(track.collectionId) : null,
    track: track.trackNumber ?? 0,
    disc: track.discNumber ?? 1,
  };
}

export function parseIds(raw: string): string[] {
  return raw
    .split(/[,.]/)
    .map((id) => id.trim())
    .filter((id) => /^\d{1,15}$/.test(id))
    .slice(0, MAX_IDS);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const ids = typeof req.query.ids === "string" ? parseIds(req.query.ids) : [];
  const album = typeof req.query.album === "string" ? parseIds(req.query.album)[0] : undefined;

  let url: string;
  if (album) {
    url = `${ITUNES_BASE}/lookup?id=${album}&entity=song&limit=60&country=${COUNTRY}`;
  } else if (ids.length > 0) {
    url = `${ITUNES_BASE}/lookup?id=${ids.join(",")}&country=${COUNTRY}`;
  } else if (q.length >= 2) {
    const params = new URLSearchParams({
      term: q.slice(0, 100),
      entity: "song",
      limit: "10",
      country: COUNTRY,
    });
    url = `${ITUNES_BASE}/search?${params}`;
  } else {
    return res.status(400).json({ error: "Informe q (texto) ou ids" });
  }

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Aura/1.0 (+https://musical-aura.vercel.app)" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(502).json({ error: "Falha ao consultar o catálogo" });
    }

    const data = (await response.json()) as { results?: ItunesTrack[] };
    if (album) {
      const info = (data.results ?? []).map(mapItunesAlbum).find((a): a is Album => a !== null) ?? null;
      const tracks = (data.results ?? [])
        .map(mapItunesTrack)
        .filter((song): song is Song => song !== null && song.albumId === album)
        .sort((a, b) => a.disc - b.disc || a.track - b.track);
      res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=604800");
      return res.status(200).json({ album: info, songs: tracks });
    }
    const songs = (data.results ?? [])
      .map(mapItunesTrack)
      .filter((song): song is Song => song !== null);

    const ordered = ids.length
      ? ids
          .map((id) => songs.find((song) => song.id === id))
          .filter((song): song is Song => Boolean(song))
      : songs;

    res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=604800");
    return res.status(200).json({ songs: ordered });
  } catch (error) {
    console.error("api/songs:", error);
    res.setHeader("Cache-Control", "no-store");
    const timedOut = (error as Error).name === "TimeoutError";
    return res.status(timedOut ? 504 : 502).json({ error: "Falha ao consultar o catálogo" });
  }
}
