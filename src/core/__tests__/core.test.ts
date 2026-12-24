import { describe, expect, it } from "vitest";
import { contrastRatio, inkFor, pushToContrast, hexToHsl } from "../color";
import { detectKey, keyName } from "../harmony";
import { parseLrc, sectionsFromLyrics, fallbackSections, type LyricLine } from "../lyrics";
import { analyzeSamples, estimatePulse } from "../analysis";
import { buildDna, formatDuration, seeded } from "../dna";
import { paletteFromPixels } from "../palette";
import { decodeRing, encodeRing, SLOTS } from "../code";
import { scanRing } from "../scan";
import { buildAlbumDna } from "../album";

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
    chroma[9] = 1;
    chroma[0] = 0.7;
    chroma[4] = 0.8;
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

function songForm(form: string): LyricLine[] {
  return form.split(" ").map((entry) => {
    const [time, id, words] = entry.split(",").map(Number);
    return { time, text: id ? Array.from({ length: words }, (_, i) => `linha${id}palavra${i}`).join(" ") : "" };
  });
}

const REPEATED_VERSE = "17.8,1,3 19.7,2,4 21.8,3,6 26.1,4,4 28.2,5,3 30.3,6,5 34.8,7,4 39.1,8,6 43.2,9,6 47.4,10,8 51.7,11,4 53.6,12,4 56,13,6 60.1,14,3 62.2,15,3 64.4,16,4 68.9,17,4 73.2,18,5 77.3,19,6 81.8,20,7 85.7,1,3 87.9,2,4 89.8,21,5 94.1,4,4 96.3,5,3 98.3,6,5 102.8,7,4 107.3,8,6 111.4,9,6 115.4,10,8 119.5,11,4 121.8,22,3 123.8,23,5 128.1,14,3 130.2,15,3 132.2,16,4 136.8,17,4 140.9,18,5 145.2,19,6 149.6,20,7 153.5,1,3 155.7,2,4 157.8,1,3 162,1,3 164.3,2,4 166.2,1,3 170.5,1,3 173,2,4 175,1,3 179.2,0,0 196,1,3 197.2,2,4 200.2,3,6 201.9,24,3 203,5,3 204.7,6,5 209,7,4 210.9,8,6 213,9,6 215.5,10,8 217.6,0,0";
const LOOSE_REPEATS = "20.3,1,5 26.9,2,7 30.7,3,4 36.3,4,6 42.4,5,6 47,6,7 52.5,7,3 57.1,8,5 62,9,3 66.8,10,8 72,11,3 77.3,12,2 82.8,13,1 87.5,13,1 93.7,0,0 103.6,14,7 110.4,15,7 114.9,16,4 123.5,17,4 129.2,18,5 131.2,19,6 140.2,20,4 144.9,20,4 150.2,20,4 154.9,21,3 158.6,22,2 161.3,23,2 163.9,24,2 166.3,25,1 170.7,26,1 175.5,27,4 178.1,28,5 180.7,29,5 183.4,30,2 185.9,31,4 190.6,32,3 196.3,33,2 201.3,33,2 204.8,0,0";
const VARIED_CHORUS = "20.6,1,5 26,2,7 31.8,3,6 37.6,4,5 43.4,5,5 49.2,6,4 55,7,5 60.9,8,5 66.6,9,5 70.7,0,0 72.9,10,4 78,11,7 84.2,12,5 90.2,13,7 94.1,0,0 96.2,14,5 101.8,15,5 107.4,16,5 113.3,17,5 118.8,18,5 124.7,8,5 130.4,7,5 136.2,19,5 142.1,10,4 147.3,11,7 153.7,20,7 161,21,5 171.8,22,4 177.8,23,5 191.6,0,0 194.8,24,1 204.6,25,4 210.6,26,3 214.4,0,0 216.4,8,5 222.3,7,5 228.3,19,5 231.9,0,0 234.3,10,4 239.8,11,7 245.8,12,5 251.8,12,5 254.2,0,0";

describe("contagem de refrões", () => {
  const chorusesOf = (form: string, duration: number) => sectionsFromLyrics(songForm(form), duration).filter((s) => s.kind === "refrão");

  it("não confunde verso repetido com refrão", () => {
    const choruses = chorusesOf(REPEATED_VERSE, 250);
    expect(choruses).toHaveLength(2);
    expect(choruses[0].start).toBeCloseTo(60.1, 1);
    expect(choruses[1].start).toBeCloseTo(128.1, 1);
    expect(choruses.map((s) => s.repeats)).toEqual([2, 2]);
  });
  it("ignora linhas curtas repetidas isoladamente", () => {
    expect(chorusesOf(LOOSE_REPEATS, 302)).toHaveLength(0);
  });
  it("reconhece refrão com pequenas variações", () => {
    expect(chorusesOf(VARIED_CHORUS, 259)).toHaveLength(3);
  });
  it("mantém os trechos contíguos até o fim", () => {
    const sections = sectionsFromLyrics(songForm(REPEATED_VERSE), 250);
    expect(sections[0].start).toBe(0);
    expect(sections[sections.length - 1].end).toBe(250);
    for (let i = 1; i < sections.length; i++) expect(sections[i].start).toBeCloseTo(sections[i - 1].end, 5);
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
    const samples = synth(12, rate, [220, 261.63, 329.63, 440, 523.25], 120);
    const profile = await analyzeSamples(samples, rate);
    expect(keyName(profile.key)).toBe("Lá menor");
    expect(Math.abs(profile.pulse - 120)).toBeLessThanOrEqual(6);
    expect(profile.frames.length).toBeGreaterThan(200);
    expect(profile.texture).toBeLessThan(0.3);
  });
});

describe("pulso contínuo", () => {
  const rate = 22050;
  const chord = [220, 261.63, 329.63];

  it.each([90, 97.5, 104, 120, 122, 124, 128])("mede %s bpm com erro menor que 0,5", async (bpm) => {
    const profile = await analyzeSamples(synth(20, rate, chord, bpm), rate);
    expect(Math.abs(profile.pulse - bpm)).toBeLessThan(0.5);
    expect(profile.pulseConfidence).toBeGreaterThan(0.5);
  });
  it("separa andamentos vizinhos", async () => {
    const pulses: number[] = [];
    for (const bpm of [118, 120, 122, 124, 126]) pulses.push((await analyzeSamples(synth(20, rate, chord, bpm), rate)).pulse);
    expect(new Set(pulses).size).toBe(5);
    expect([...pulses].sort((a, b) => a - b)).toEqual(pulses);
  });
  it("não inventa pulso em sinal contínuo, ruído ou silêncio", async () => {
    const random = seeded(7);
    const signals = [
      Float32Array.from({ length: rate * 12 }, (_, i) => 0.4 * Math.sin((2 * Math.PI * 440 * i) / rate)),
      Float32Array.from({ length: rate * 12 }, () => 0.3 * (random() * 2 - 1)),
      new Float32Array(rate * 12),
    ];
    for (const samples of signals) {
      const profile = await analyzeSamples(samples, rate);
      expect(profile.pulse).toBe(0);
      expect(profile.pulseConfidence).toBeLessThan(0.12);
    }
  });
  it("devolve zero quando há poucos quadros", () => {
    expect(estimatePulse([0, 1, 0, 1], 21.5)).toEqual({ pulse: 0, pulseConfidence: 0, density: 0 });
  });
});

describe("faixas de frequência", () => {
  const rate = 22050;
  const sine = (freq: number, gain = 0.5) => Float32Array.from({ length: rate * 4 }, (_, i) => gain * Math.sin((2 * Math.PI * freq * i) / rate));

  it.each([
    [80, "bass"],
    [800, "mid"],
    [5000, "treble"],
  ] as const)("concentra %i Hz em %s", async (freq, band) => {
    const { bands, frames } = await analyzeSamples(sine(freq), rate);
    for (const name of ["bass", "mid", "treble"] as const) {
      if (name === band) expect(bands[name]).toBeGreaterThan(0.95);
      else expect(bands[name]).toBeLessThan(0.05);
      for (const frame of frames) {
        expect(frame[name]).toBeGreaterThanOrEqual(0);
        expect(frame[name]).toBeLessThanOrEqual(1);
      }
    }
  });
  it("não depende do volume da gravação", async () => {
    const loud = await analyzeSamples(sine(80, 0.8), rate);
    const quiet = await analyzeSamples(sine(80, 0.08), rate);
    expect(quiet.bands.bass).toBeCloseTo(loud.bands.bass, 3);
  });
  it("zera as faixas no silêncio", async () => {
    expect((await analyzeSamples(new Float32Array(rate * 2), rate)).bands).toEqual({ bass: 0, mid: 0, treble: 0 });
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
  it("informa se a leitura veio do áudio ou da semente", async () => {
    const sound = await analyzeSamples(synth(4, 22050, [220, 330], 100), 22050);
    expect(buildDna(input)).toMatchObject({ source: "seed", audioCoverage: 0 });
    expect(buildDna({ ...input, sound })).toMatchObject({ source: "audio", audioCoverage: 1 });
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
  it("mede a proporção de cada cor", () => {
    const pixels: number[] = [];
    for (let i = 0; i < 700; i++) pixels.push(20, 30, 70, 255);
    for (let i = 0; i < 200; i++) pixels.push(240, 190, 60, 255);
    for (let i = 0; i < 100; i++) pixels.push(230, 90, 140, 255);
    const { dominant, colors, swatches } = paletteFromPixels(pixels);
    expect(swatches.map((s) => s.hex)).toEqual([dominant, ...colors]);
    expect(swatches.reduce((sum, s) => sum + s.weight, 0)).toBeCloseTo(1, 6);
    expect(swatches[0].weight).toBeCloseTo(0.7, 6);
    expect(swatches.map((s) => s.weight).filter(Boolean).sort((a, b) => b - a)).toEqual([0.7, 0.2, 0.1]);
  });
  it("dá peso zero às cores geradas", () => {
    const pixels = Array.from({ length: 100 }, () => [120, 40, 40, 255]).flat();
    const { colors, swatches } = paletteFromPixels(pixels);
    expect(colors).toHaveLength(4);
    expect(swatches.map((s) => s.weight)).toEqual([1, 0, 0, 0, 0]);
    expect(paletteFromPixels([]).swatches.reduce((sum, s) => sum + s.weight, 0)).toBe(1);
  });
});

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
  it("informa quantas faixas foram ouvidas", async () => {
    const sound = await analyzeSamples(synth(4, 22050, [220, 330], 100), 22050);
    const partial = { ...input, tracks: input.tracks.map((track, i) => ({ ...track, sound: i === 0 ? sound : null })) };
    expect(buildAlbumDna(input)).toMatchObject({ source: "seed", audioCoverage: 0 });
    const dna = buildAlbumDna(partial);
    expect(dna.source).toBe("audio");
    expect(dna.audioCoverage).toBeCloseTo(1 / 3, 6);
  });
});
