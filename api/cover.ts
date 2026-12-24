import type { VercelRequest, VercelResponse } from "@vercel/node";

const TIMEOUT_MS = 6000;
const ALLOWED_HOST = /(^|\.)mzstatic\.com$/;

export function isAllowedCoverUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && ALLOWED_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const raw = typeof req.query.url === "string" ? req.query.url : "";
  if (!isAllowedCoverUrl(raw)) {
    return res.status(400).json({ error: "URL de capa inválida" });
  }

  try {
    const response = await fetch(raw, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.startsWith("image/")) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(502).json({ error: "Capa indisponível" });
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, s-maxage=2592000, max-age=86400, immutable");
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("api/cover:", error);
    res.setHeader("Cache-Control", "no-store");
    const timedOut = (error as Error).name === "TimeoutError";
    return res.status(timedOut ? 504 : 502).json({ error: "Capa indisponível" });
  }
}
