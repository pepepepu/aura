import { useEffect, useRef } from "react";
import type { AuraField as AuraFieldModel } from "../core/aura";
import { createAudioSampler, createAuraRenderer, DEFAULT_DETAIL, scaleSignal, STILL_TIME, type AudioSignal, type AuraRenderer } from "../core/auraRender";

interface AuraFieldProps {
  field: AuraFieldModel;
  getAudioTime?: () => number | null;
  className?: string;
}

interface Scene {
  field: AuraFieldModel;
  renderer: AuraRenderer;
  sample: (time: number | null) => AudioSignal | null;
  opacity: number;
}

interface Engine {
  show(field: AuraFieldModel): void;
  dispose(): void;
}

const MAX_PIXEL_RATIO = 2;
const MAX_PIXELS = 2_400_000;
const DETAIL_STEPS = [DEFAULT_DETAIL, 16_000, 9_000];
const FRAME_BUDGET_MS = 7;
const SAMPLE_FRAMES = 45;
const AUDIO_FADE_SECONDS = 0.7;
const FIELD_FADE_SECONDS = 1.6;
const MAX_SCENES = 3;

const createScene = (field: AuraFieldModel, opacity: number): Scene => ({ field, renderer: createAuraRenderer(field), sample: createAudioSampler(field), opacity });

function createEngine(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, initial: AuraFieldModel, readTime: () => number | null): Engine {
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let scenes = [createScene(initial, 1)];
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
    for (const { renderer, opacity } of scenes) {
      renderer.draw(ctx, {
        width: canvas.width,
        height: canvas.height,
        time,
        signal,
        opacity: opacity * opacity * (3 - 2 * opacity),
        detail: DETAIL_STEPS[level],
        grainSize: Math.max(1, Math.round(ratio * 0.75)),
      });
    }
  };

  const trim = (keep: number) => {
    for (const scene of scenes.slice(0, scenes.length - keep)) scene.renderer.dispose();
    scenes = scenes.slice(-keep);
    scenes[0].opacity = 1;
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const delta = previous ? Math.min(0.1, (now - previous) / 1000) : 0;
    previous = now;
    time += delta;
    const newest = scenes[scenes.length - 1];
    for (const scene of scenes) scene.opacity = Math.min(1, scene.opacity + delta / FIELD_FADE_SECONDS);
    if (newest.opacity === 1 && scenes.length > 1) trim(1);
    const current = newest.sample(readTime());
    if (current) heard = current;
    presence = Math.max(0, Math.min(1, presence + (current ? delta : -delta) / AUDIO_FADE_SECONDS));
    const start = performance.now();
    paint(scaleSignal(heard, presence));
    spent += performance.now() - start;
    if (++counted === SAMPLE_FRAMES) {
      if (scenes.length === 1 && spent / counted > FRAME_BUDGET_MS && level < DETAIL_STEPS.length - 1) level++;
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
      time = STILL_TIME;
      trim(1);
      paint(null);
    } else if (!document.hidden) {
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

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  document.addEventListener("visibilitychange", update);
  motionQuery.addEventListener("change", update);

  return {
    show(field) {
      if (scenes[scenes.length - 1].field === field) return;
      scenes.push(createScene(field, 0));
      if (scenes.length > MAX_SCENES) trim(MAX_SCENES);
      if (motionQuery.matches || document.hidden) update();
    },
    dispose() {
      halt();
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      motionQuery.removeEventListener("change", update);
      for (const scene of scenes) scene.renderer.dispose();
      canvas.width = canvas.height = 0;
    },
  };
}

export function AuraField({ field, getAudioTime, className }: AuraFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const fieldRef = useRef(field);
  const audioTimeRef = useRef(getAudioTime);

  useEffect(() => {
    audioTimeRef.current = getAudioTime;
  }, [getAudioTime]);

  useEffect(() => {
    fieldRef.current = field;
    engineRef.current?.show(field);
  }, [field]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;
    const engine = createEngine(canvas, ctx, fieldRef.current, () => audioTimeRef.current?.() ?? null);
    engineRef.current = engine;
    return () => {
      engineRef.current = null;
      engine.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className={className} style={{ display: "block", width: "100%", height: "100%", background: field.surface }} aria-hidden="true" />;
}
