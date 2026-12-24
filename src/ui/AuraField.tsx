import { useEffect, useRef } from "react";
import type { AuraField as AuraFieldModel } from "../core/aura";
import { createAuraMorph, type AuraTint } from "../core/auraMorph";
import { createAudioSampler, createAuraRenderer, DEFAULT_DETAIL, scaleSignal, STILL_TIME, WAVE_SECONDS, type AudioSignal, type AuraWave } from "../core/auraRender";

export interface AuraPulse {
  x: number;
  y: number;
}

export type AuraSound = Pick<AuraFieldModel, "frames" | "frameRate">;

interface AuraFieldProps {
  field: AuraFieldModel;
  pulse?: AuraPulse | null;
  sound?: AuraSound | null;
  paused?: boolean;
  getAudioTime?: () => number | null;
  onTint?: (tint: AuraTint, settled: boolean) => void;
  className?: string;
}

interface Engine {
  show(field: AuraFieldModel): void;
  pulse(origin: AuraPulse, force: number): void;
  listen(sound: AuraSound): void;
  rest(paused: boolean): void;
  dispose(): void;
}

const MAX_PIXEL_RATIO = 2;
const MAX_PIXELS = 2_400_000;
const DETAIL_STEPS = [DEFAULT_DETAIL, 13_000, 8_000];
const FRAME_BUDGET_MS = 7;
const SAMPLE_FRAMES = 45;
const AUDIO_FADE_SECONDS = 0.7;
const MAX_WAVES = 3;

function createEngine(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, initial: AuraFieldModel, readTime: () => number | null, tell: (tint: AuraTint, settled: boolean) => void): Engine {
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const morph = createAuraMorph(initial);
  const renderer = createAuraRenderer(morph.aura);
  let shown = initial;
  let moving = false;
  let resting = false;
  let sample = createAudioSampler(initial);
  let waves: AuraWave[] = [];
  let frame = 0;
  let previous = 0;
  let time = STILL_TIME;
  let presence = 0;
  let heard: AudioSignal | null = null;
  let level = 0;
  let spent = 0;
  let counted = 0;
  let ratio = 1;

  const paint = (signal: AudioSignal | null) => {
    renderer.draw(ctx, {
      width: canvas.width,
      height: canvas.height,
      time,
      signal,
      waves,
      detail: DETAIL_STEPS[level],
      grainSize: Math.max(1, Math.round(ratio * 0.8)),
    });
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const delta = previous ? Math.min(0.1, (now - previous) / 1000) : 0;
    previous = now;
    time += delta;
    if (moving) {
      moving = morph.step(delta, time);
      tell(morph.tint(), !moving);
    }
    for (const wave of waves) wave.age += delta;
    waves = waves.filter((wave) => wave.age < WAVE_SECONDS);
    const current = sample(readTime());
    if (current) heard = current;
    presence = Math.max(0, Math.min(1, presence + (current ? delta : -delta) / AUDIO_FADE_SECONDS));
    const start = performance.now();
    paint(scaleSignal(heard, presence));
    spent += performance.now() - start;
    if (++counted === SAMPLE_FRAMES) {
      if (spent / counted > FRAME_BUDGET_MS && level < DETAIL_STEPS.length - 1) level++;
      spent = counted = 0;
    }
  };

  const halt = () => {
    cancelAnimationFrame(frame);
    frame = previous = 0;
  };

  const update = () => {
    halt();
    if (!canvas.width || !canvas.height) return;
    if (motionQuery.matches) {
      morph.settle(time);
      if (moving) tell(morph.tint(), true);
      moving = false;
      time = STILL_TIME;
      waves = [];
      paint(null);
    } else if (!document.hidden && !resting) {
      frame = requestAnimationFrame(tick);
    }
  };

  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    const wanted = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    ratio = Math.min(wanted, Math.sqrt(MAX_PIXELS / Math.max(1, clientWidth * clientHeight)));
    const width = Math.round(clientWidth * ratio);
    const height = Math.round(clientHeight * ratio);
    if (width === canvas.width && height === canvas.height && frame) return;
    canvas.width = width;
    canvas.height = height;
    if (width && height) paint(scaleSignal(heard, presence));
    update();
  };

  const pulse = ({ x, y }: AuraPulse, force: number) => {
    if (motionQuery.matches || document.hidden) return;
    waves = [...waves.slice(1 - MAX_WAVES), { x, y, age: 0, force }];
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  document.addEventListener("visibilitychange", update);
  motionQuery.addEventListener("change", update);

  return {
    pulse,
    listen(sound) {
      sample = createAudioSampler(sound);
    },
    rest(paused) {
      if (resting === paused) return;
      resting = paused;
      update();
    },
    show(field) {
      if (shown === field) return;
      const heardTracks = new Set(shown.layers.filter((layer) => layer.origin === "cover").map((layer) => layer.track));
      const spark = field.layers.find((layer) => layer.origin === "cover" && !heardTracks.has(layer.track));
      shown = field;
      morph.aim(field);
      moving = true;
      if (spark) pulse(spark, 1);
      if (motionQuery.matches || document.hidden) update();
    },
    dispose() {
      halt();
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      motionQuery.removeEventListener("change", update);
      renderer.dispose();
      canvas.width = canvas.height = 0;
    },
  };
}

export function AuraField({ field, pulse, sound, paused = false, getAudioTime, onTint, className }: AuraFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const fieldRef = useRef(field);
  const audioTimeRef = useRef(getAudioTime);
  const tintRef = useRef(onTint);

  useEffect(() => {
    audioTimeRef.current = getAudioTime;
  }, [getAudioTime]);

  useEffect(() => {
    tintRef.current = onTint;
  }, [onTint]);

  useEffect(() => {
    fieldRef.current = field;
    engineRef.current?.show(field);
  }, [field]);

  useEffect(() => {
    engineRef.current?.listen(sound ?? field);
  }, [sound, field]);

  useEffect(() => {
    engineRef.current?.rest(paused);
  }, [paused]);

  useEffect(() => {
    if (pulse) engineRef.current?.pulse(pulse, 1.3);
  }, [pulse]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;
    const engine = createEngine(canvas, ctx, fieldRef.current, () => audioTimeRef.current?.() ?? null, (tint, settled) => tintRef.current?.(tint, settled));
    engineRef.current = engine;
    return () => {
      engineRef.current = null;
      engine.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className={className} style={{ display: "block", width: "100%", height: "100%", background: field.surface }} aria-hidden="true" />;
}
