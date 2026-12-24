import { describe, expect, it } from "vitest";
import { createAuraMorph, MORPH_SECONDS } from "../auraMorph";
import { paintAura, prepareAura, type PreparedAura } from "../auraRender";
import { hexToOklab } from "../color";
import { homeFieldFor } from "../home";
import { paletteFromPixels } from "../palette";

const solid = (r: number, g: number, b: number) => paletteFromPixels(Array.from({ length: 80 }, () => [r, g, b, 255]).flat());
const cover = (id: string, slot: number, color: [number, number, number]) => ({ id, slot, palette: solid(...color) });

const REST = homeFieldFor({ ritual: false, searching: false, covers: [] });
const SEARCH = homeFieldFor({ ritual: false, searching: true, covers: [] });
const ALTAR = homeFieldFor({ ritual: true, searching: false, covers: [] });
const ONE = homeFieldFor({ ritual: true, searching: false, covers: [cover("1", 0, [240, 190, 40])] });
const TWO = homeFieldFor({ ritual: true, searching: false, covers: [cover("1", 0, [240, 190, 40]), cover("2", 1, [30, 80, 220])] });

const FRAME = 1 / 60;

function paint(aura: PreparedAura, time: number) {
  const pixels = new Uint8ClampedArray(24 * 40 * 4);
  paintAura(aura, { width: 24, height: 40, time }, pixels);
  return pixels;
}

function difference(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
}

describe("morphing da malha", () => {
  it("muda de estado sem nenhum salto entre quadros", () => {
    const morph = createAuraMorph(REST);
    let time = 40;
    let previous = paint(morph.aura, time);
    for (const next of [SEARCH, ALTAR, ONE, TWO, ALTAR, REST]) {
      morph.aim(next);
      for (let i = 0; i < 30; i++) {
        time += FRAME;
        morph.step(FRAME, time);
        const current = paint(morph.aura, time);
        expect(difference(previous, current)).toBeLessThan(9);
        previous = current;
      }
    }
  });

  it("chega ao destino no tempo previsto", () => {
    const morph = createAuraMorph(REST);
    morph.aim(SEARCH);
    for (let elapsed = 0; elapsed < MORPH_SECONDS; elapsed += FRAME) morph.step(FRAME, elapsed);
    const goal = prepareAura(SEARCH);
    morph.aura.layers.forEach((layer, i) => {
      expect(layer.x).toBeCloseTo(goal.layers[i].x, 1);
      expect(layer.radius).toBeCloseTo(goal.layers[i].radius, 1);
    });
    for (let i = 0; i < 90; i++) morph.step(FRAME, 2);
    expect(morph.step(FRAME, 2)).toBe(false);
    expect(morph.aura.layers[0].x).toBe(goal.layers[0].x);
  });

  it("interpola a tinta junto com a malha, sem piscar", () => {
    const morph = createAuraMorph(ALTAR);
    morph.aim(ONE);
    expect(ALTAR.polarity).toBe("deep");
    expect(ONE.polarity).toBe("radiant");
    let previous = hexToOklab(morph.tint().ink);
    let steps = 0;
    for (let i = 0; i < 90; i++) {
      morph.step(FRAME, i * FRAME);
      const current = hexToOklab(morph.tint().ink);
      expect(Math.abs(current[0] - previous[0])).toBeLessThan(0.16);
      if (Math.abs(current[0] - previous[0]) > 0.002) steps++;
      previous = current;
    }
    expect(steps).toBeGreaterThan(6);
    expect(morph.tint()).toEqual({ surface: ONE.surface, ink: ONE.ink, inkSoft: ONE.inkSoft, hairline: ONE.hairline, focusRing: ONE.focusRing, shade: ONE.shade, glow: ONE.glow });
    expect(morph.aura.radiance).toBe(1);
  });

  it("aceita uma troca no meio do caminho", () => {
    const morph = createAuraMorph(REST);
    morph.aim(SEARCH);
    for (let i = 0; i < 12; i++) morph.step(FRAME, i * FRAME);
    const before = morph.aura.layers.map((layer) => layer.x);
    morph.aim(REST);
    expect(morph.aura.layers.map((layer) => layer.x)).toEqual(before);
    morph.settle(1);
    expect(paint(morph.aura, 0)).toHaveLength(24 * 40 * 4);
    expect(morph.aura.layers.map((layer) => layer.x)).toEqual(REST.layers.map((layer) => layer.x));
  });

  it("mantém a respiração contínua quando o ritmo muda com o campo já em uso", () => {
    const morph = createAuraMorph(REST);
    const before = paint(morph.aura, 3_600);
    morph.aim(TWO);
    morph.step(FRAME, 3_600);
    expect(difference(before, paint(morph.aura, 3_600))).toBeLessThan(6);
  });
});
