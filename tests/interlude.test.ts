import { describe, expect, it, vi } from "vitest";
import { buildRitualAura, buildSynastryAura, buildTrackAura, type AuraField, type AuraTrackInput } from "../src/core/aura";
import { paintAura, prepareAura, type PreparedAura } from "../src/core/auraRender";
import { trueLight } from "../src/core/chroma";
import { contrastRatio, hexToOklch } from "../src/core/color";
import { blendAura, bodiesAt, createInterludeRenderer, fusedAt, gatherAt, INTERLUDE_SECONDS, poleOf, pulseAt, registerAt, ringsAt, stageAura, stopFrame, type InterludeScene } from "../src/core/interludeRender";
import { paletteFromPixels } from "../src/core/palette";
import { createInterlude } from "../src/ui/interlude";

const COLORS = [[20, 60, 140], [200, 60, 30], [20, 120, 70]];
const paletteOf = ([r, g, b]: number[]) => paletteFromPixels(Array.from({ length: 80 }, () => [r, g, b, 255]).flat());
const input = (i: number): AuraTrackInput => ({ song: { id: String(i + 11), title: `Faixa ${i}`, artist: "Aura" }, duration: 200, sound: null, palette: paletteOf(COLORS[i]) });

const fieldFor = (bodies: number): AuraField => (bodies === 1 ? buildTrackAura(input(0)) : bodies === 2 ? buildSynastryAura([input(0), input(1)]) : buildRitualAura([input(0), input(1), input(2)])).field;
const huesFor = (bodies: number, field: AuraField) => COLORS.slice(0, bodies).map((color) => trueLight(paletteOf(color).dominant, field.polarity));
const MODES = [1, 2, 3].map((bodies) => ({ bodies, field: fieldFor(bodies), hues: huesFor(bodies, fieldFor(bodies)) }));

function fakeContext() {
  const calls: { name: string; args: unknown[] }[] = [];
  const state: Record<string, unknown> = {};
  const context = new Proxy(state, {
    get: (target, name: string) =>
      name in target
        ? target[name]
        : (...args: unknown[]) => {
            calls.push({ name, args });
            if (name === "createImageData") return { data: new Uint8ClampedArray(Number(args[0]) * Number(args[1]) * 4) };
            return name === "createPattern" ? {} : undefined;
          },
  });
  return { calls, context: context as unknown as CanvasRenderingContext2D };
}

const fakeCanvas = () => {
  const { calls, context } = fakeContext();
  return { canvas: { width: 0, height: 0, style: {} as CSSStyleDeclaration, getContext: () => context } as unknown as HTMLCanvasElement, calls };
};

describe("cadência de stop-motion", () => {
  it("troca de 10 a 12 quadros por segundo, com pausas desiguais", () => {
    const frames = Array.from({ length: 6000 }, (_, i) => stopFrame(i / 1000));
    const starts = frames.filter((frame, i) => frame.index !== frames[i - 1]?.index).map(({ time }) => time);
    expect(starts.length / 6).toBeGreaterThanOrEqual(10);
    expect(starts.length / 6).toBeLessThanOrEqual(12);
    const holds = new Set(starts.slice(1).map((time, i) => Math.round((time - starts[i]) * 24)));
    expect([...holds].sort()).toEqual([2, 3]);
    frames.forEach(({ index, time }, i) => {
      expect(time).toBeLessThanOrEqual(i / 1000 + 1e-6);
      expect(index).toBeGreaterThanOrEqual(frames[i - 1]?.index ?? 0);
    });
  });

  it("desloca o registro entre meio e um pixel e meio, sempre igual para o mesmo quadro", () => {
    for (let i = 0; i < 200; i++) {
      const { x, y } = registerAt(i);
      expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(0.499);
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(1.501);
      expect(registerAt(i)).toEqual({ x, y });
    }
    expect(registerAt(1)).not.toEqual(registerAt(2));
  });

  it("completa o gesto em até 3 s quando tudo já chegou e espera o tempo real quando não", () => {
    expect(INTERLUDE_SECONDS).toBeGreaterThanOrEqual(2.6);
    expect(INTERLUDE_SECONDS).toBeLessThanOrEqual(3);
    expect(fusedAt(0)).toBe(INTERLUDE_SECONDS);
    expect(gatherAt(fusedAt(0), 0)).toBe(1);
    expect(gatherAt(30, null)).toBeLessThan(0.65);
    expect(gatherAt(fusedAt(4), 4)).toBe(1);
    for (const readyAt of [null, 0, 0.4, 2.2]) {
      const values = Array.from({ length: 400 }, (_, i) => gatherAt(i / 100, readyAt));
      values.forEach((value, i) => {
        expect(value).toBeGreaterThanOrEqual((values[i - 1] ?? 0) - 1e-9);
        expect(value - (values[i - 1] ?? 0)).toBeLessThan(0.03);
      });
    }
  });
});

describe("coreografia dos corpos", () => {
  it("parte de polos opostos na sinastria e cruza os corpos antes de fundir", () => {
    const [a, b] = [0, 1].map((body) => poleOf(body, 2, 0, 0));
    expect(b.x - a.x).toBeGreaterThan(0.5);
    const sides = Array.from({ length: 50 }, (_, i) => poleOf(0, 2, i / 50, 0).x < poleOf(1, 2, i / 50, 0).x);
    expect(new Set(sides).size).toBe(2);
    const [near, far] = [0, 1].map((body) => poleOf(body, 2, 0.97, 0));
    expect(Math.hypot(near.x - far.x, near.y - far.y)).toBeLessThan(0.06);
  });

  it("mostra a cor de cada música no início e a cor da aura no fim", () => {
    for (const { bodies, field, hues } of MODES) {
      const early = bodiesAt(field, hues, 0.2, stopFrame(0.2));
      const late = bodiesAt(field, hues, 1, stopFrame(2.8));
      expect(early).toHaveLength(field.layers.length);
      const leads = hues.map((_, body) => early[field.layers.findIndex(({ track }) => track === body)]);
      expect(new Set(leads.map(({ color }) => color.join())).size).toBe(bodies);
      late.forEach((layer, i) => {
        expect(Math.abs(layer.x - field.layers[i].x)).toBeLessThan(0.01);
        expect(Math.abs(layer.y - field.layers[i].y)).toBeLessThan(0.01);
      });
    }
  });

  it("treme de quadro em quadro e repete o mesmo desenho para o mesmo quadro", () => {
    const { field, hues } = MODES[1];
    expect(bodiesAt(field, hues, 0.4, { index: 5, time: 0.4 })).toEqual(bodiesAt(field, hues, 0.4, { index: 5, time: 0.4 }));
    expect(bodiesAt(field, hues, 0.4, { index: 6, time: 0.4 })).not.toEqual(bodiesAt(field, hues, 0.4, { index: 5, time: 0.4 }));
  });

  it("mantém os corpos legíveis sob a tinta da aura", () => {
    for (const [r, g, b] of [[20, 60, 140], [200, 60, 30], [240, 220, 60], [90, 80, 10], [250, 200, 220], [120, 120, 120]]) {
      const { field } = buildTrackAura({ ...input(0), palette: paletteOf([r, g, b]) });
      const light = trueLight(paletteOf([r, g, b]).dominant, field.polarity);
      expect(contrastRatio(field.ink, light)).toBeGreaterThanOrEqual(4.5);
      if (field.polarity === "deep") expect(hexToOklch(light).h > 60 && hexToOklch(light).h < 125 && hexToOklch(light).c > 0.05).toBe(false);
    }
  });

  it("fecha o círculo de uma música por inteiro e o sustenta antes de dissolver", () => {
    const TAU = Math.PI * 2;
    const closedAt = Array.from({ length: 400 }, (_, i) => i / 100).find((time) => gatherAt(time, 0) === 1)!;
    expect(fusedAt(0) - closedAt).toBeGreaterThanOrEqual(0.3);
    for (let time = closedAt; time <= fusedAt(0); time += 0.05) {
      const rings = ringsAt(1, gatherAt(time, 0), time);
      for (const { sweep, radius, x, y } of rings) {
        expect(sweep).toBeCloseTo(TAU, 10);
        expect([radius, x, y]).toEqual([1, 0, 0]);
      }
    }
    expect(ringsAt(1, 0.4, 0.5).every(({ sweep }) => sweep < TAU * 0.8)).toBe(true);
    expect(pulseAt(fusedAt(0) - 0.2, 0)).toBeGreaterThan(1.02);
    expect(pulseAt(closedAt, 0)).toBeCloseTo(1, 1);
    expect(pulseAt(fusedAt(0), 0)).toBeCloseTo(1, 6);
    expect(pulseAt(1, null)).toBe(1);
  });

  it("fecha os traços da gravura, um por corpo", () => {
    expect([1, 2, 3].map((bodies) => ringsAt(bodies, 0.5, 0).length)).toEqual([2, 2, 3]);
    for (const bodies of [1, 2, 3]) {
      expect(ringsAt(bodies, 0, 0)[0].sweep).toBeLessThan(2);
      expect(ringsAt(bodies, 1, 0)[0].sweep).toBeCloseTo(Math.PI * 2, 5);
    }
  });
});

describe("luz do interlúdio", () => {
  const SIZE = { width: 26, height: 56 };
  const lightOf = (aura: PreparedAura, index: number) => {
    const out = new Uint8ClampedArray(SIZE.width * SIZE.height * 4);
    paintAura(aura, { ...SIZE, time: 7.5 + index * 0.05, signal: null }, out);
    let sum = 0;
    for (let i = 0; i < out.length; i += 4) sum += 0.2126 * out[i] + 0.7152 * out[i + 1] + 0.0722 * out[i + 2];
    return sum / (out.length / 4) / 255;
  };
  const ritualOf = (colors: number[][]) => {
    const inputs = colors.map((color, i) => ({ ...input(i), palette: paletteOf(color) }));
    const { field } = buildRitualAura([inputs[0], inputs[1], inputs[2]]);
    return { field, hues: inputs.map(({ palette }) => trueLight(palette.dominant, field.polarity)) };
  };

  it("não pisca no Ritual: nenhum quadro fica mais escuro que as pontas nem salta do anterior", () => {
    for (const colors of [COLORS, [[250, 210, 90], [250, 170, 190], [170, 210, 250]], [[30, 10, 60], [90, 20, 30], [10, 60, 60]]]) {
      const { field, hues } = ritualOf(colors);
      const aura = prepareAura(field);
      const lights: number[] = [];
      for (let time = 0; time <= INTERLUDE_SECONDS; time += 1 / 12) {
        const stop = stopFrame(time);
        stageAura(aura, field, hues, gatherAt(stop.time, 0), stop);
        lights.push(lightOf(aura, stop.index));
      }
      const floor = Math.min(lights[0], lights.at(-1)!);
      expect(Math.min(...lights)).toBeGreaterThan(floor * 0.88);
      lights.slice(1).forEach((light, i) => expect(Math.abs(light - lights[i])).toBeLessThan(0.05));
    }
  });

  it("mistura cor, posição e movimento do campo provisório com o final", () => {
    const { field, hues } = MODES[2];
    const other = { ...field, layers: field.layers.map((layer, i) => ({ ...layer, color: field.layers[(i + 1) % field.layers.length].color, x: 1 - layer.x })) };
    const mixed = (share: number) => {
      const [aura, before] = [prepareAura(other), prepareAura(field)];
      stageAura(aura, other, hues, 1, stopFrame(1));
      stageAura(before, field, hues, 1, stopFrame(1));
      blendAura(aura, before, share);
      return aura.layers.map(({ x, color }) => [x, ...color]).flat();
    };
    const [start, half, end] = [0, 0.5, 1].map(mixed);
    half.forEach((value, i) => expect(value).toBeCloseTo((start[i] + end[i]) / 2, 6));
    expect(start).not.toEqual(end);
  });
});

describe("desenho do interlúdio", () => {
  const scene = (patch: Partial<InterludeScene>): InterludeScene => ({ width: 60, height: 120, ratio: 1, bodies: 1, field: null, hues: [], ink: "#fff", time: 0.4, readyAt: null, ...patch });

  it("desenha só a gravura até as cores chegarem e a cena inteira depois, nos três modos", () => {
    for (const mode of MODES) {
      const renderer = createInterludeRenderer(() => fakeCanvas().canvas);
      const { calls, context } = fakeContext();
      renderer.draw(context, scene({ bodies: mode.bodies }));
      expect(calls.some(({ name }) => name === "stroke")).toBe(true);
      expect(calls.some(({ name }) => name === "drawImage")).toBe(false);
      for (const time of [0, 0.7, 2, 2.9]) {
        calls.length = 0;
        renderer.draw(context, scene({ ...mode, time, readyAt: 0.2 }));
        expect(calls.filter(({ name }) => name === "drawImage")).toHaveLength(1);
        for (const { name, args } of calls) if (name === "lineTo") expect(args.every((value) => Number.isFinite(value))).toBe(true);
      }
      renderer.dispose();
    }
  });
});

describe("motor do interlúdio", () => {
  function run(still = false) {
    const queue = new Map<number, (now: number) => void>();
    let id = 0;
    const renderer = { draw: vi.fn(), dispose: vi.fn() };
    const onFused = vi.fn();
    const { canvas } = fakeCanvas();
    const interlude = createInterlude({
      canvas,
      still,
      onFused,
      renderer,
      readInk: () => "#fff",
      request: (tick) => {
        queue.set(++id, tick);
        return id;
      },
      cancel: (frame) => queue.delete(frame),
    });
    let now = 1000;
    const advance = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        now += 1000 / 60;
        const jobs = [...queue.values()];
        queue.clear();
        for (const job of jobs) job(now);
      }
    };
    interlude.resize(100, 200, 2);
    interlude.feed(MODES[1]);
    interlude.start();
    return { interlude, renderer, onFused, canvas, queue, advance };
  }

  it("redesenha na cadência manual, não a cada quadro da tela", () => {
    const { renderer, advance } = run();
    renderer.draw.mockClear();
    advance(2);
    expect(renderer.draw.mock.calls.length).toBeGreaterThanOrEqual(18);
    expect(renderer.draw.mock.calls.length).toBeLessThanOrEqual(24);
  });

  it("segura o gesto mínimo, funde uma vez e para", () => {
    const { interlude, onFused, queue, advance } = run();
    interlude.ready();
    advance(2.5);
    expect(onFused).not.toHaveBeenCalled();
    advance(0.6);
    expect(onFused).toHaveBeenCalledTimes(1);
    expect(queue.size).toBe(0);
    interlude.ready();
    advance(1);
    expect(onFused).toHaveBeenCalledTimes(1);
  });

  it("espera a análise terminar", () => {
    const { interlude, onFused, advance } = run();
    advance(5);
    expect(onFused).not.toHaveBeenCalled();
    interlude.ready();
    advance(1.85);
    expect(onFused).toHaveBeenCalledTimes(1);
  });

  it("cancela tudo e libera o canvas se a pessoa voltar no meio", () => {
    const { interlude, onFused, renderer, canvas, queue, advance } = run();
    interlude.ready();
    advance(0.5);
    interlude.dispose();
    renderer.draw.mockClear();
    advance(3);
    expect(queue.size).toBe(0);
    expect(renderer.draw).not.toHaveBeenCalled();
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(onFused).not.toHaveBeenCalled();
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
  });

  it("só acelera o fim quando a análise já terminou", () => {
    const { interlude, onFused, queue, advance } = run();
    interlude.hurry();
    advance(3.5);
    expect(onFused).not.toHaveBeenCalled();
    const quick = run();
    quick.interlude.ready();
    quick.advance(0.3);
    quick.interlude.hurry();
    quick.advance(0.6);
    expect(quick.onFused).toHaveBeenCalledTimes(1);
    expect(quick.queue.size).toBe(0);
    expect(queue.size).toBe(1);
  });

  it("passa do campo provisório ao final aos poucos, sem recomeçar", () => {
    const { interlude, renderer, advance } = run();
    advance(0.5);
    const final = { ...MODES[1], field: { ...MODES[1].field, surface: "#200a10" } };
    interlude.feed(final);
    renderer.draw.mockClear();
    advance(1);
    const scenes = renderer.draw.mock.calls.map(([, scene]) => scene as InterludeScene);
    const shares = scenes.map(({ origin }) => origin!.share);
    expect(scenes.every(({ field, origin }) => field === final.field && origin!.field === MODES[1].field)).toBe(true);
    expect(shares[0]).toBeLessThan(0.2);
    shares.slice(1).forEach((share, i) => {
      expect(share).toBeGreaterThan(shares[i]);
      expect(share - shares[i]).toBeLessThan(0.2);
    });
    expect(shares.at(-1)).toBeGreaterThan(1);
    expect(scenes.every(({ time }, i) => !i || time > scenes[i - 1].time)).toBe(true);
  });

  it("fica parado e sem espera artificial com movimento reduzido", () => {
    const { interlude, onFused, renderer, queue } = run(true);
    expect(queue.size).toBe(0);
    const times = new Set(renderer.draw.mock.calls.map(([, scene]) => (scene as InterludeScene).time));
    expect(times.size).toBe(1);
    interlude.ready();
    expect(onFused).toHaveBeenCalledTimes(1);
  });
});
