import { describe, expect, it } from "vitest";
import { contrastRatio, inkFor, pushToContrast, hexToHsl } from "../color";
import { detectKey, keyName } from "../harmony";
import { parseLrc, sectionsFromLyrics, fallbackSections } from "../lyrics";
import { analyzeSamples } from "../analysis";
import { buildDna, formatDuration } from "../dna";
import { paletteFromPixels } from "../palette";

describe("cor dinâmica do texto", () => {
  const backgrounds = ["#101010", "#f4efe6", "#7a7a7a", "#3355aa", "#e6c200", "#8a2be2", "#ff6f61"];
  it("sempre atinge contraste AA com o fundo", () => {
    for (const bg of backgrounds) {
      const ink = inkFor(bg, ["#ff8a1f", "#5aa6ff", "#2fbf5b"]);
      expect(contrastRatio(ink, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("mantém o matiz da cor original", () => {
    const pushed = pushToContrast("#e8202a", "#2a0d0d");
    expect(Math.abs(hexToHsl(pushed).h - hexToHsl("#e8202a").h)).toBeLessThan(8);
  });
});

describe("harmonia", () => {
  it("reconhece Lá menor", () => {
    const chroma = new Array(12).fill(0.02);
    chroma[9] = 1; // Lá
    chroma[0] = 0.7; // Dó
    chroma[4] = 0.8; // Mi
    expect(keyName(detectKey(chroma))).toBe("Lá menor");
  });
  it("reconhece Sol maior", () => {
    const chroma = new Array(12).fill(0.02);
    chroma[7] = 1;
    chroma[11] = 0.7;
    chroma[2] = 0.8;
    expect(keyName(detectKey(chroma))).toBe("Sol maior");
  });
});

const LRC = [
  "[00:00.00] ",
  "[00:14.00] primeira linha do verso",
  "[00:17.00] segunda linha do verso",
  "[00:20.00] terceira linha",
  "[00:23.00] quarta linha",
  "[00:30.00] esse é o refrão",
  "[00:33.00] que sempre volta",
  "[00:40.00] ",
  "[00:52.00] outro verso aqui",
  "[00:55.00] com outras palavras",
  "[00:58.00] e mais uma",
  "[01:06.00] esse é o refrão",
  "[01:09.00] que sempre volta",
  "[01:16.00] ",
  "[01:40.00] esse é o refrão",
  "[01:43.00] que sempre volta",
].join("\n");

describe("forma pela letra", () => {
  it("lê as marcações de tempo", () => {
    const lines = parseLrc(LRC);
    expect(lines[1]).toEqual({ time: 14, text: "primeira linha do verso" });
  });
  it("encontra intro, versos, refrões e final", () => {
    const sections = sectionsFromLyrics(parseLrc(LRC), 130);
    const kinds = sections.map((s) => s.kind);
    expect(kinds[0]).toBe("intro");
    expect(kinds.filter((k) => k === "refrão")).toHaveLength(3);
    expect(kinds).toContain("instrumental");
    expect(kinds[kinds.length - 1]).toBe("final");
    expect(sections[0].start).toBe(0);
    expect(sections[sections.length - 1].end).toBe(130);
    for (let i = 1; i < sections.length; i++) expect(sections[i].start).toBeCloseTo(sections[i - 1].end, 5);
  });
  it("acha o refrão mesmo colado no verso", () => {
    const lines: string[] = [];
    let t = 10;
    for (let rep = 0; rep < 3; rep++) {
      for (const l of ["verso a", "verso b", "verso c", "verso d"]) {
        lines.push(`[0${Math.floor(t / 60)}:${String((t % 60).toFixed(2)).padStart(5, "0")}] ${l}${rep}`);
        t += 3.5;
      }
      for (const l of ["é a aura da canção", "que mora no coração"]) {
        lines.push(`[0${Math.floor(t / 60)}:${String((t % 60).toFixed(2)).padStart(5, "0")}] ${l}`);
        t += 3.5;
      }
      t += 3;
    }
    const sections = sectionsFromLyrics(parseLrc(lines.join("\n")), 160);
    expect(sections.filter((s) => s.kind === "refrão")).toHaveLength(3);
    expect(sections.filter((s) => s.kind === "verso").length).toBeGreaterThanOrEqual(3);
  });

  it("sem letra, divide só pela duração", () => {
    expect(fallbackSections(200).map((s) => s.kind)).toEqual(["intro", "instrumental", "final"]);
  });
});

function synth(seconds: number, rate: number, freqs: number[], bpm: number): Float32Array {
  const out = new Float32Array(seconds * rate);
  const beat = Math.round((60 / bpm) * rate);
  for (let i = 0; i < out.length; i++) {
    let v = 0;
    for (const f of freqs) v += Math.sin((2 * Math.PI * f * i) / rate) / freqs.length;
    const sinceBeat = i % beat;
    const env = 0.35 + 0.65 * Math.exp(-sinceBeat / (rate * 0.06));
    out[i] = v * env * 0.6;
  }
  return out;
}

describe("análise do som", () => {
  it("acha o tom e o pulso de um acorde pulsante", async () => {
    const rate = 22050;
    // Lá menor: Lá, Dó, Mi em várias oitavas, pulsando a 120 bpm.
    const samples = synth(12, rate, [220, 261.63, 329.63, 440, 523.25], 120);
    const profile = await analyzeSamples(samples, rate);
    expect(keyName(profile.key)).toBe("Lá menor");
    expect(Math.abs(profile.pulse - 120)).toBeLessThanOrEqual(6);
    expect(profile.frames.length).toBeGreaterThan(200);
    expect(profile.texture).toBeLessThan(0.3);
  });
});

describe("DNA", () => {
  const input = {
    song: { id: "1", title: "Teste", artist: "Aura" },
    duration: 130,
    sound: null,
    sections: sectionsFromLyrics(parseLrc(LRC), 130),
    hasLyrics: true,
    palette: { dominant: "#1b2a4a", colors: ["#f2c14e", "#e86a92", "#5ad1c4", "#c3b1e1"] },
  };
  it("é determinístico", () => {
    expect(JSON.stringify(buildDna(input))).toBe(JSON.stringify(buildDna(input)));
  });
  it("vai do centro para fora, com texto legível", () => {
    const dna = buildDna(input);
    expect(dna.rings.length).toBeGreaterThanOrEqual(44);
    for (let i = 1; i < dna.rings.length; i++) expect(dna.rings[i].radius).toBeGreaterThan(dna.rings[i - 1].radius);
    expect(dna.rings[dna.rings.length - 1].radius).toBeLessThan(1);
    expect(contrastRatio(dna.ink, dna.background)).toBeGreaterThanOrEqual(4.5);
    expect(dna.readings.find((r) => r.label === "Forma")?.value).toBe("3 refrões · 2:10");
  });
  it("formata duração", () => {
    expect(formatDuration(251)).toBe("4:11");
  });
});

describe("paleta", () => {
  it("separa fundo e cores vivas", () => {
    const pixels: number[] = [];
    for (let i = 0; i < 900; i++) pixels.push(20, 30, 70, 255);
    for (let i = 0; i < 200; i++) pixels.push(240, 190, 60, 255);
    for (let i = 0; i < 120; i++) pixels.push(230, 90, 140, 255);
    const palette = paletteFromPixels(pixels);
    expect(contrastRatio(palette.dominant, "#141e46")).toBeLessThan(1.3);
    expect(palette.colors.length).toBeGreaterThanOrEqual(4);
  });
});

import { decodeRing, encodeRing, SLOTS } from "../code";

describe("código no anel", () => {
  it("codifica e lê de volta, em qualquer rotação, direção e polaridade", () => {
    for (const [kind, id] of [["song", "1440857781"], ["album", "1440857705"], ["song", "7"]] as const) {
      const ring = encodeRing(kind, id).map((on) => (on ? 0.9 : 0.1));
      expect(ring).toHaveLength(SLOTS);
      const rotated = ring.slice(37).concat(ring.slice(0, 37));
      expect(decodeRing(rotated)).toEqual({ kind, id });
      expect(decodeRing([...rotated].reverse())).toEqual({ kind, id });
      expect(decodeRing(rotated.map((v) => 1 - v))).toEqual({ kind, id });
    }
  });
  it("recusa leitura com erro", () => {
    const ring: number[] = encodeRing("song", "1440857781").map((on) => (on ? 1 : 0));
    ring[20] = 1 - ring[20];
    ring[21] = 1 - ring[21];
    expect(decodeRing(ring)).toBeNull();
  });
});

import { scanRing } from "../scan";

describe("leitura pela câmera", () => {
  it("acha o código mesmo fora do centro e com o raio diferente do guia", () => {
    const w = 320;
    const h = 320;
    const slots = encodeRing("song", "1440857781");
    const cx = 166;
    const cy = 156;
    const R = 118;
    const rot = 1.234;
    const data = new Float32Array(w * h).fill(40);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dist = Math.hypot(x - cx, y - cy);
        if (Math.abs(dist - R) > 3) continue;
        let a = Math.atan2(y - cy, x - cx) - rot;
        a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        if (slots[Math.floor((a / (Math.PI * 2)) * SLOTS)]) data[y * w + x] = 230;
      }
    }
    expect(scanRing({ data, width: w, height: h }, { cx: 160, cy: 160, r: 108 })).toEqual({ kind: "song", id: "1440857781" });
  });
});

import { buildAlbumDna } from "../album";

describe("DNA de álbum", () => {
  const input = {
    album: { id: "99", title: "Disco", artist: "Banda" },
    tracks: [
      { title: "Um", duration: 200, sound: null },
      { title: "Dois", duration: 120, sound: null },
      { title: "Três", duration: 300, sound: null },
    ],
    palette: { dominant: "#1b2a4a", colors: ["#f2c14e", "#e86a92", "#5ad1c4", "#c3b1e1"] },
  };
  it("divide os anéis entre as faixas e marca as fronteiras", () => {
    const dna = buildAlbumDna(input);
    expect(dna.kind).toBe("album");
    expect(dna.rings.length).toBeGreaterThanOrEqual(48);
    expect(dna.rings.filter((r) => r.boundary)).toHaveLength(2);
    expect(dna.marks?.map((m) => m.label)).toEqual(["Um", "Dois", "Três"]);
    expect(dna.readings.find((r) => r.label === "Forma")?.value).toBe("3 faixas · 10:20");
    expect(JSON.stringify(buildAlbumDna(input))).toBe(JSON.stringify(dna));
  });
});
