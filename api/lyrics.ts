import type { VercelRequest, VercelResponse } from "@vercel/node";

const LRCLIB = "https://lrclib.net/api";
const TIMEOUT_MS = 4000;
const HEADERS = {
  "User-Agent": "Aura/1.0 (+https://musical-aura.vercel.app)",
  "Lrclib-Client": "Aura (https://musical-aura.vercel.app)",
};

export interface LrclibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  syncedLyrics?: string | null;
}

export interface LyricsPayload {
  found: boolean;
  instrumental: boolean;
  duration: number | null;
  synced: string | null;
}

export function pickRecord(records: LrclibRecord[], duration: number): LrclibRecord | null {
  const scored = records
    .filter((r) => r.syncedLyrics || r.instrumental)
    .map((r) => ({ r, diff: duration && r.duration ? Math.abs(r.duration - duration) : 0 }))
    .filter((x) => !duration || x.diff <= 8)
    .sort((a, b) => Number(Boolean(b.r.syncedLyrics)) - Number(Boolean(a.r.syncedLyrics)) || a.diff - b.diff);
  return scored[0]?.r ?? null;
}

export function toPayload(record: LrclibRecord | null): LyricsPayload {
  if (!record) return { found: false, instrumental: false, duration: null, synced: null };
  return {
    found: true,
    instrumental: Boolean(record.instrumental),
    duration: record.duration ?? null,
    synced: record.syncedLyrics ?? null,
  };
}

class LrclibError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`LRCLIB respondeu ${status}`);
    this.name = "LrclibError";
    this.status = status;
  }
}

async function query<T>(path: string, params: URLSearchParams): Promise<T | null> {
  const response = await fetch(`${LRCLIB}/${path}?${params}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new LrclibError(response.status);
  return (await response.json()) as T;
}

const text = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const track = text(req.query.track);
  const artist = text(req.query.artist);
  const album = text(req.query.album);
  const duration = Number(req.query.duration) || 0;
  if (!track || !artist) return res.status(400).json({ error: "Informe track e artist" });

  try {
    let record: LrclibRecord | null = null;
    let failure: unknown = null;

    if (duration) {
      const params = new URLSearchParams({ track_name: track, artist_name: artist, duration: String(Math.round(duration)) });
      if (album) params.set("album_name", album);
      try {
        const exact = await query<LrclibRecord>("get", params);
        if (exact) record = pickRecord([exact], duration);
      } catch (error) {
        if (error instanceof LrclibError && error.status === 429) throw error;
        failure = error;
      }
    }

    if (!record) {
      const params = new URLSearchParams({ track_name: track, artist_name: artist });
      record = pickRecord((await query<LrclibRecord[]>("search", params)) ?? [], duration);
    }

    if (!record && failure) throw failure;

    res.setHeader("Cache-Control", "s-maxage=604800, stale-while-revalidate=2592000");
    return res.status(200).json(toPayload(record));
  } catch (error) {
    console.error("api/lyrics:", error);
    res.setHeader("Cache-Control", "no-store");
    const timedOut = (error as Error).name === "TimeoutError";
    return res.status(timedOut ? 504 : 502).json({ error: "Falha ao consultar as letras" });
  }
}
