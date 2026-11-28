import type { VercelRequest, VercelResponse } from "@vercel/node";

// Credenciais do Spotify ficam só no servidor (variáveis de ambiente da Vercel).
const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;

// Cache do token entre invocações da mesma instância da função.
let cachedToken: { value: string; expires: number } | null = null;

async function getClientToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expires) {
    return cachedToken.value;
  }

  const auth = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64");
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  if (!response.ok) {
    throw new Error(`Spotify token request failed: ${response.status}`);
  }

  const data = (await response.json()) as {
    access_token: string;
    expires_in: number;
  };
  cachedToken = {
    value: data.access_token,
    expires: Date.now() + (data.expires_in - 60) * 1000,
  };
  return cachedToken.value;
}

/**
 * GET /api/spotify-search?track=<nome>&artist=<artista>
 * Retorna a primeira faixa encontrada no Spotify, ou null.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const track = typeof req.query.track === "string" ? req.query.track : "";
  const artist = typeof req.query.artist === "string" ? req.query.artist : "";
  if (!track || !artist) {
    return res.status(400).json({ error: "Parâmetros track e artist são obrigatórios" });
  }

  if (!CLIENT_ID || !CLIENT_SECRET) {
    return res.status(500).json({ error: "Spotify não configurado no servidor" });
  }

  try {
    const token = await getClientToken();
    const query = encodeURIComponent(`track:${track} artist:${artist}`);
    const response = await fetch(
      `https://api.spotify.com/v1/search?q=${query}&type=track&limit=1`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!response.ok) {
      return res.status(502).json({ error: "Erro na busca do Spotify" });
    }

    const data = (await response.json()) as { tracks?: { items?: unknown[] } };
    res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate");
    return res.status(200).json({ track: data.tracks?.items?.[0] ?? null });
  } catch (error) {
    console.error("spotify-search:", error);
    return res.status(502).json({ error: "Falha ao consultar o Spotify" });
  }
}
