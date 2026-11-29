import type { VercelRequest, VercelResponse } from "@vercel/node";

/**
 * GET /api/lyrics?track=&artist=&album=&duration=
 *
 * Busca a letra sincronizada no LRCLIB (base aberta e gratuita).
 * O Aura usa só os tempos das linhas para entender a forma da música:
 * onde há voz, onde há pausa e o que se repete.
 * Passa pelo servidor para guardar em cache e poupar o LRCLIB.
 */

const LRCLIB = "https://lrclib.net/api";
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

/** Entre vários resultados, escolhe o que tem tempos e a duração mais próxima. */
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

const text = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const track = text(req.query.track);
  const artist = text(req.query.artist);
  const album = text(req.query.album);
  const duration = Number(req.query.duration) || 0;
  if (!track || !artist) return res.status(400).json({ error: "Informe track e artist" });

  try {
    let record: LrclibRecord | null = null;

    if (duration) {
      const params = new URLSearchParams({ track_name: track, artist_name: artist, duration: String(Math.round(duration)) });
      if (album) params.set("album_name", album);
      const exact = await fetch(`${LRCLIB}/get?${params}`, { headers: HEADERS });
      if (exact.ok) record = pickRecord([(await exact.json()) as LrclibRecord], duration);
    }

    if (!record) {
      const params = new URLSearchParams({ track_name: track, artist_name: artist });
      const search = await fetch(`${LRCLIB}/search?${params}`, { headers: HEADERS });
      if (search.ok) record = pickRecord((await search.json()) as LrclibRecord[], duration);
    }

    res.setHeader("Cache-Control", "s-maxage=604800, stale-while-revalidate=2592000");
    return res.status(200).json(toPayload(record));
  } catch (error) {
    console.error("api/lyrics:", error);
    return res.status(502).json({ error: "Falha ao consultar as letras" });
  }
}
