import { describe, expect, it } from "vitest";
import { DEEP_CEILING, harmonize, polarityOf, RADIANT_FLOOR, type ColorSource } from "../chroma";
import { contrastRatio, hexToOklab, hexToOklch, hslToHex, oklabToHex, relativeLuminance, type Oklab } from "../color";
import { seeded } from "../hash";
import { luminanceRange, tintFor, worstContrast } from "../ink";

const sources = (...colors: string[]): ColorSource[] => colors.map((hex) => ({ hex, weight: 1 }));
const auraOf = (...colors: string[]) => {
  const harmony = harmonize(sources(...colors));
  const all = [...harmony.colors, harmony.surface];
  return { ...harmony, all, tint: tintFor(all) };
};
const hueGap = (a: string, b: string) => Math.abs(((hexToOklch(a).h - hexToOklch(b).h + 540) % 360) - 180);

function mixtures(colors: string[], count: number, seed: number): string[] {
  const random = seeded(seed);
  const points = colors.map(hexToOklab);
  return Array.from({ length: count }, () => {
    const shares = points.map(() => -Math.log(1 - random() * 0.999));
    const total = shares.reduce((sum, share) => sum + share, 0);
    return oklabToHex([0, 1, 2].map((k) => points.reduce((sum, point, i) => sum + (point[k] * shares[i]) / total, 0)) as Oklab);
  });
}

const LUMINOUS = [["#ffd23f", "#ff9f8a", "#bfe3ff"], ["#fdfdfc", "#e7d4cb", "#f0c9a8"], ["#ffe600", "#ffb000", "#fff2a8"], ["#f7a8b8", "#ffd9a0", "#fff4e0"]];
const NOCTURNAL = [["#5a1420", "#9c2a1c", "#1a0709"], ["#1b3a8a", "#0b1530", "#4a3a6a"], ["#1d6b45", "#0e2a1c", "#123a3a"], ["#000000", "#111111", "#030304"]];
const OPPOSED = [["#e01f35", "#1fb45a", "#2a4fe0"], ["#ff6a00", "#00b5e0", "#8a2be2"], ["#ffe600", "#00e5ff", "#ff00aa"], ["#7a8a2a", "#8a2be2", "#e01f35"], ["#ffcf3a", "#1b3a8a", "#1d6b45"]];

describe("tinta dinâmica", () => {
  it.each(LUMINOUS)("usa tinta escura e tingida sobre auras luminosas (%s, %s, %s)", (...colors) => {
    const { polarity, all, tint } = auraOf(...colors);
    expect(polarity).toBe("radiant");
    expect(relativeLuminance(tint.ink)).toBeLessThan(0.05);
    for (const point of [...all, ...mixtures(all, 400, 7)]) {
      expect(contrastRatio(tint.ink, point)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tint.inkSoft, point)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tint.focusRing, point)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tint.hairline, point)).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(NOCTURNAL)("usa tinta clara e tingida sobre auras profundas (%s, %s, %s)", (...colors) => {
    const { polarity, all, tint } = auraOf(...colors);
    expect(polarity).toBe("deep");
    expect(relativeLuminance(tint.ink)).toBeGreaterThan(0.7);
    for (const point of [...all, ...mixtures(all, 400, 8)]) {
      expect(contrastRatio(tint.ink, point)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tint.inkSoft, point)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tint.focusRing, point)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tint.hairline, point)).toBeGreaterThanOrEqual(3);
    }
  });

  it("carrega o matiz da aura, nunca branco ou preto puros", () => {
    for (const colors of [...LUMINOUS, ...NOCTURNAL, ...OPPOSED]) {
      const { all, tint } = auraOf(...colors);
      for (const color of Object.values(tint)) {
        expect(["#ffffff", "#000000"]).not.toContain(color);
        expect(hexToOklch(color).c).toBeGreaterThan(0.004);
      }
      expect(hueGap(tint.inkSoft, all[0])).toBeLessThan(45);
      expect(worstContrast(tint.ink, all)).toBeGreaterThan(worstContrast(tint.inkSoft, all));
    }
  });

  it("puxa a tinta das auras douradas para o sépia, longe do oliva", () => {
    for (const colors of [["#ffe600", "#ffb000", "#fff2a8"], ["#f0ce61", "#ffd23f", "#e8c65a"]]) {
      const { tint } = auraOf(...colors);
      for (const color of [tint.ink, tint.inkSoft, tint.shade]) expect(hexToOklch(color).h).toBeLessThan(75);
    }
  });

  it("separa sombra e luz do duotone nas duas polaridades", () => {
    for (const colors of [...LUMINOUS, ...NOCTURNAL, ...OPPOSED]) {
      const { tint } = auraOf(...colors);
      expect(contrastRatio(tint.shade, tint.glow)).toBeGreaterThan(6);
    }
  });

  it("é pura e muda com o fundo", () => {
    const all = auraOf(...OPPOSED[0]).all;
    expect(tintFor(all)).toEqual(tintFor([...all]));
    expect(tintFor(all).ink).not.toBe(auraOf(...LUMINOUS[0]).tint.ink);
  });

  it("reconhece o pior ponto, inclusive quando a cor está no meio da faixa", () => {
    const { low, high } = luminanceRange(["#101010", "#e0e0e0"]);
    expect(low).toBeLessThan(0.01);
    expect(high).toBeGreaterThan(0.7);
    expect(worstContrast("#808080", ["#101010", "#e0e0e0"])).toBe(1);
  });
});

describe("harmonia de três a quatro cores", () => {
  it("aproxima capas opostas sem lama e sem perder contraste", () => {
    for (const colors of OPPOSED) {
      const { polarity, all, tint } = auraOf(...colors);
      expect(all).toHaveLength(4);
      expect(new Set(all).size).toBe(4);
      for (const a of all) for (const b of all) expect(hueGap(a, b)).toBeLessThan(100);
      for (const point of mixtures(all, 500, 9)) {
        const { l, c, h } = hexToOklch(point);
        expect(c).toBeGreaterThan(0.02);
        if (polarity === "deep") expect(l > 0.3 && h > 58 && h < 128).toBe(false);
        else expect(l).toBeGreaterThan(0.68);
        expect(contrastRatio(tint.inkSoft, point)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("mantém cada aura em uma faixa coesa de luminância", () => {
    const random = seeded(31);
    for (let i = 0; i < 200; i++) {
      const colors = Array.from({ length: 3 }, () => hslToHex({ h: random() * 360, s: random(), l: random() }));
      const { polarity, colors: lights, all, tint } = auraOf(...colors);
      for (const color of lights) {
        if (polarity === "deep") expect(relativeLuminance(color)).toBeLessThanOrEqual(DEEP_CEILING + 0.002);
        else expect(relativeLuminance(color)).toBeGreaterThanOrEqual(RADIANT_FLOOR - 0.002);
      }
      expect(worstContrast(tint.ink, all)).toBeGreaterThanOrEqual(4.5);
      expect(worstContrast(tint.inkSoft, all)).toBeGreaterThanOrEqual(4.5);
      expect(worstContrast(tint.hairline, all)).toBeGreaterThanOrEqual(3);
    }
  });

  it("separa capas iguais e deixa as neutras seguirem a família das outras", () => {
    expect(new Set(auraOf("#e01f35", "#e01f35", "#e01f35").colors).size).toBe(3);
    const { colors } = auraOf("#ffcf3a", "#ff9a5a", "#fdfdfd");
    expect(hueGap(colors[2], colors[0])).toBeLessThan(40);
  });

  it("leva as capas douradas escuras para a brasa, nunca para o verde", () => {
    for (const color of ["#6b4a00", "#5c5200", "#7a5a12"]) {
      const { polarity, colors } = harmonize(sources(color, color, color));
      expect(polarity).toBe("deep");
      for (const light of colors) expect(hexToOklch(light).h < 45 || hexToOklch(light).h > 300).toBe(true);
    }
  });

  it("escolhe a polaridade pela luz das capas", () => {
    expect(polarityOf(sources("#fdf6e3", "#ffd23f"))).toBe("radiant");
    expect(polarityOf(sources("#0b1530", "#3a1020"))).toBe("deep");
    expect(polarityOf([])).toBe("deep");
  });
});
