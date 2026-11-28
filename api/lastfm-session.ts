import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createHash } from "node:crypto";

// O shared secret do Last.fm fica só no servidor (variáveis de ambiente da Vercel).
const API_KEY = process.env.LASTFM_API_KEY;
const SHARED_SECRET = process.env.LASTFM_SHARED_SECRET;

/**
 * POST /api/lastfm-session  body: { token: string }
 * Troca o token do callback do Last.fm por uma session key.
 * A assinatura (api_sig) é calculada aqui para o segredo nunca ir ao navegador.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = typeof req.body?.token === "string" ? req.body.token : "";
  if (!token) {
    return res.status(400).json({ error: "Token ausente" });
  }

  if (!API_KEY || !SHARED_SECRET) {
    return res.status(500).json({ error: "Last.fm não configurado no servidor" });
  }

  const apiSig = createHash("md5")
    .update(`api_key${API_KEY}methodauth.getSessiontoken${token}${SHARED_SECRET}`)
    .digest("hex");

  const params = new URLSearchParams({
    method: "auth.getSession",
    api_key: API_KEY,
    token,
    api_sig: apiSig,
    format: "json",
  });

  try {
    const response = await fetch(`https://ws.audioscrobbler.com/2.0/?${params}`, {
      method: "POST",
    });
    const data = (await response.json()) as {
      error?: number;
      message?: string;
      session?: { key: string; name: string };
    };

    if (data.error || !data.session) {
      return res.status(401).json({ error: data.message ?? "Sessão inválida" });
    }

    return res.status(200).json({ key: data.session.key, name: data.session.name });
  } catch (error) {
    console.error("lastfm-session:", error);
    return res.status(502).json({ error: "Falha ao consultar o Last.fm" });
  }
}
