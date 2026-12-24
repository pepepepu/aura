import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSongs, hearSong, loadPalette, measureSong, searchSongs } from "../src/services/music";
import { paletteFromPixels } from "../src/core/palette";

const fallback = paletteFromPixels([]);
const fetchMock = vi.fn<typeof fetch>();
let coverMode: "ok" | "error" | "hang" = "ok";
let coverRequests = 0;

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  crossOrigin = "";

  set src(value: string) {
    if (!value) return;
    coverRequests++;
    if (coverMode === "ok") queueMicrotask(() => this.onload?.());
    if (coverMode === "error") queueMicrotask(() => this.onerror?.());
  }
}

const pixels = new Uint8ClampedArray(48 * 48 * 4).fill(200);
const fakeDocument = {
  createElement: () => ({
    getContext: () => ({ drawImage: () => undefined, getImageData: () => ({ data: pixels }) }),
  }),
};

function hangUntilAborted(_url: unknown, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const signal = init!.signal!;
    signal.addEventListener("abort", () => reject(signal.reason));
  });
}

const song = (id: string) => ({
  id,
  title: "Teste",
  artist: "Aura",
  album: "Disco",
  cover: "https://is1-ssl.mzstatic.com/100x100bb.jpg",
  genre: "",
  previewUrl: "https://audio-ssl.itunes.apple.com/p.m4a",
  durationMs: 200_000,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("Image", FakeImage);
  vi.stubGlobal("document", fakeDocument);
  coverMode = "ok";
  coverRequests = 0;
});

afterEach(() => {
  fetchMock.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("busca no cliente", () => {
  it("expõe erro de tempo esgotado", async () => {
    fetchMock.mockImplementation(hangUntilAborted);
    const expectation = expect(searchSongs("aura")).rejects.toMatchObject({ name: "TimeoutError" });
    await vi.advanceTimersByTimeAsync(10_000);
    await expectation;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("mantém o cancelamento como AbortError", async () => {
    fetchMock.mockImplementation(hangUntilAborted);
    const controller = new AbortController();
    const expectation = expect(searchSongs("aura", controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await expectation;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("expõe falha do servidor e limpa o temporizador", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 502 }));
    await expect(searchSongs("aura")).rejects.toThrow("Falha na busca");
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("paleta da capa", () => {
  it("tenta de novo depois de uma falha e guarda o sucesso", async () => {
    coverMode = "error";
    expect(await loadPalette(song("p1"))).toEqual(fallback);
    coverMode = "ok";
    expect(await loadPalette(song("p1"))).not.toEqual(fallback);
    await loadPalette(song("p1"));
    expect(coverRequests).toBe(2);
  });

  it("usa a reserva quando a capa não responde", async () => {
    coverMode = "hang";
    const palette = loadPalette(song("p2"));
    await vi.advanceTimersByTimeAsync(8_000);
    expect(await palette).toEqual(fallback);
  });
});

describe("leitura com serviços lentos", () => {
  it("usa a duração do catálogo sem consultar a letra", async () => {
    await expect(measureSong(song("m1"))).resolves.toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("desiste da letra em quatro segundos quando falta a duração", async () => {
    fetchMock.mockImplementation(hangUntilAborted);
    let seconds: number | null = null;
    void measureSong({ ...song("m2"), durationMs: 0 }).then((value) => (seconds = value));
    await vi.advanceTimersByTimeAsync(3_900);
    expect(seconds).toBeNull();
    await vi.advanceTimersByTimeAsync(200);
    expect(seconds).toBe(210);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("aproveita a duração informada pela letra", async () => {
    fetchMock.mockResolvedValue(Response.json({ found: true, instrumental: false, duration: 187, synced: null }));
    await expect(measureSong({ ...song("m3"), durationMs: 0 })).resolves.toBe(187);
  });

  it("segue sem o som quando a prévia trava, falha ou não existe", async () => {
    fetchMock.mockImplementation(hangUntilAborted);
    const job = hearSong(song("s1"));
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(job).resolves.toBeNull();
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }));
    await expect(hearSong(song("s1"))).resolves.toBeNull();
    await expect(hearSong({ id: "s2", previewUrl: null })).resolves.toBeNull();
  });
});

describe("músicas por endereço", () => {
  it("devolve na ordem pedida e marca as ausentes", async () => {
    fetchMock.mockResolvedValue(Response.json({ songs: [song("12"), song("11")] }));
    const songs = await getSongs(["11", "99", "12"]);
    expect(songs.map((item) => item?.id ?? null)).toEqual(["11", null, "12"]);
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/songs?ids=11,99,12");
  });

  it("diferencia falha de conexão de ausência", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 502 }));
    await expect(getSongs(["11"])).rejects.toThrow("Falha ao carregar a música");
  });
});
