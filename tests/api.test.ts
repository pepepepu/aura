import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import songsHandler, { mapItunesAlbum, mapItunesTrack, parseIds } from "../api/songs";
import coverHandler, { isAllowedCoverUrl } from "../api/cover";
import lyricsHandler, { pickRecord, toPayload } from "../api/lyrics";

type Handler = (req: VercelRequest, res: VercelResponse) => Promise<unknown>;

async function call(handler: Handler, query: Record<string, string>) {
  const result = { status: 200, body: undefined as unknown, headers: {} as Record<string, string> };
  const res = {
    setHeader(name: string, value: string) {
      result.headers[name.toLowerCase()] = value;
      return res;
    },
    status(code: number) {
      result.status = code;
      return res;
    },
    json(data: unknown) {
      result.body = data;
      return res;
    },
    send(data: unknown) {
      result.body = data;
      return res;
    },
  };
  await handler({ method: "GET", query } as unknown as VercelRequest, res as unknown as VercelResponse);
  return result;
}

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });

function hangUntilAborted(_url: unknown, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const signal = init!.signal!;
    signal.addEventListener("abort", () => reject(signal.reason));
  });
}

describe("api/songs", () => {
  it("converte uma faixa do iTunes", () => {
    const song = mapItunesTrack({
      wrapperType: "track",
      kind: "song",
      trackId: 1440857781,
      trackName: "Velha Infância",
      artistName: "Tribalistas",
      collectionName: "Tribalistas",
      artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/Music/x/100x100bb.jpg",
      primaryGenreName: "MPB",
      previewUrl: "https://audio-ssl.itunes.apple.com/preview.m4a",
      trackTimeMillis: 250440,
      collectionId: 1440857705,
      trackNumber: 3,
    });
    expect(song).toEqual({
      id: "1440857781",
      title: "Velha Infância",
      artist: "Tribalistas",
      album: "Tribalistas",
      cover: "https://is1-ssl.mzstatic.com/image/thumb/Music/x/600x600bb.jpg",
      genre: "MPB",
      previewUrl: "https://audio-ssl.itunes.apple.com/preview.m4a",
      durationMs: 250440,
      albumId: "1440857705",
      track: 3,
      disc: 1,
    });
  });

  it("ignora resultados que não são músicas", () => {
    expect(mapItunesTrack({ wrapperType: "collection", trackId: 1 })).toBeNull();
  });

  it("valida ids", () => {
    expect(parseIds("1,2.abc,3")).toEqual(["1", "2", "3"]);
  });
});

describe("api/cover", () => {
  it("só aceita o CDN da Apple em https", () => {
    expect(isAllowedCoverUrl("https://is1-ssl.mzstatic.com/a.jpg")).toBe(true);
    expect(isAllowedCoverUrl("http://is1-ssl.mzstatic.com/a.jpg")).toBe(false);
    expect(isAllowedCoverUrl("https://evil.com/mzstatic.com.jpg")).toBe(false);
    expect(isAllowedCoverUrl("https://mzstatic.com.evil.com/a.jpg")).toBe(false);
    expect(isAllowedCoverUrl("não é url")).toBe(false);
  });
});

describe("api/lyrics", () => {
  const synced = "[00:10.00] a\n[00:12.00] b";
  it("prefere letra sincronizada com duração próxima", () => {
    const record = pickRecord(
      [
        { id: 1, duration: 300, syncedLyrics: synced },
        { id: 2, duration: 251, syncedLyrics: null },
        { id: 3, duration: 250, syncedLyrics: synced },
      ],
      251,
    );
    expect(record?.id).toBe(3);
  });

  it("descarta durações muito diferentes", () => {
    expect(pickRecord([{ id: 1, duration: 200, syncedLyrics: synced }], 251)).toBeNull();
  });

  it("monta a resposta enxuta", () => {
    expect(toPayload(null)).toEqual({ found: false, instrumental: false, duration: null, synced: null });
    expect(toPayload({ duration: 250, syncedLyrics: synced })).toEqual({ found: true, instrumental: false, duration: 250, synced });
  });
});

describe("api/songs álbum", () => {
  it("lê o registro do álbum", () => {
    expect(
      mapItunesAlbum({ wrapperType: "collection", collectionId: 9, artistName: "A", collectionName: "B", artworkUrl100: "https://x/100x100bb.jpg" }),
    ).toEqual({ id: "9", title: "B", artist: "A", cover: "https://x/600x600bb.jpg" });
    expect(mapItunesAlbum({ wrapperType: "track", kind: "song", trackId: 1 })).toBeNull();
  });
});

describe("falhas dos serviços externos", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const song = { track: "Velha Infância", artist: "Tribalistas", duration: "250" };
  const cover = { url: "https://is1-ssl.mzstatic.com/a.jpg" };
  const record = { duration: 250, syncedLyrics: "[00:10.00] a" };

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function expireImmediately() {
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException("timeout", "TimeoutError")), 0);
      return controller.signal;
    });
    fetchMock.mockImplementation(hangUntilAborted);
  }

  it("guarda em cache a letra encontrada", async () => {
    fetchMock.mockResolvedValueOnce(json(record));
    const result = await call(lyricsHandler, song);
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ found: true });
    expect(result.headers["cache-control"]).toContain("s-maxage=604800");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("guarda em cache a ausência confirmada de letra", async () => {
    fetchMock.mockResolvedValueOnce(json({}, 404)).mockResolvedValueOnce(json([]));
    const result = await call(lyricsHandler, song);
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ found: false });
    expect(result.headers["cache-control"]).toContain("s-maxage=604800");
  });

  it.each([429, 500, 503])("não guarda em cache quando as letras respondem %i", async (status) => {
    fetchMock.mockImplementation(async () => json({}, status));
    const result = await call(lyricsHandler, song);
    expect(result.status).toBe(502);
    expect(result.headers["cache-control"]).toBe("no-store");
  });

  it("não insiste na busca ampla quando há limite de requisições", async () => {
    fetchMock.mockImplementation(async () => json({}, 429));
    await call(lyricsHandler, song);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("não guarda em cache quando a rede falha", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const result = await call(lyricsHandler, song);
    expect(result.status).toBe(502);
    expect(result.headers["cache-control"]).toBe("no-store");
  });

  it("não confirma ausência quando só a busca exata falhou", async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(json([]));
    const result = await call(lyricsHandler, song);
    expect(result.status).toBe(502);
    expect(result.headers["cache-control"]).toBe("no-store");
  });

  it("aproveita a busca ampla quando a exata falha", async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(json([record]));
    const result = await call(lyricsHandler, song);
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ found: true });
  });

  it.each([
    ["letras", lyricsHandler, song],
    ["catálogo", songsHandler, { q: "tribalistas" }],
    ["capa", coverHandler, cover],
  ] as [string, Handler, Record<string, string>][])("responde 504 sem cache quando o tempo de %s se esgota", async (_name, handler, query) => {
    expireImmediately();
    const result = await call(handler, query);
    expect(result.status).toBe(504);
    expect(result.headers["cache-control"]).toBe("no-store");
  });

  it.each([
    ["catálogo", songsHandler, { q: "tribalistas" }],
    ["capa", coverHandler, cover],
  ] as [string, Handler, Record<string, string>][])("responde 502 sem cache quando %s falha", async (_name, handler, query) => {
    fetchMock.mockResolvedValue(json({}, 503));
    const result = await call(handler, query);
    expect(result.status).toBe(502);
    expect(result.headers["cache-control"]).toBe("no-store");
  });
});
