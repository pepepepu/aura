import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgeAlbumDna, forgeDna, loadPalette, searchSongs } from "../src/services/music";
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
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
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

describe("análise com serviços travados", () => {
  it("conclui a música e mantém a paleta já exibida", async () => {
    coverMode = "error";
    await loadPalette(song("p3"));
    coverMode = "ok";
    fetchMock.mockImplementation(hangUntilAborted);
    const job = forgeDna(song("p3"));
    await vi.advanceTimersByTimeAsync(15_000);
    expect((await job).rings.length).toBeGreaterThan(0);
    expect(coverRequests).toBe(1);
  });

  it("conclui um álbum longo dentro do limite total", async () => {
    fetchMock.mockImplementation(hangUntilAborted);
    const tracks = Array.from({ length: 40 }, (_, i) => song(`t${i}`));
    const job = forgeAlbumDna({ id: "a1", title: "Disco", artist: "Aura", cover: tracks[0].cover }, tracks);
    await vi.advanceTimersByTimeAsync(60_000);
    expect((await job).kind).toBe("album");
    expect(vi.getTimerCount()).toBe(0);
  });
});
