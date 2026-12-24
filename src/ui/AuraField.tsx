import { useEffect, useRef } from "react";
import type { AuraField as AuraFieldModel } from "../core/aura";
import { createAudioSampler, createAuraRenderer, DEFAULT_DETAIL, scaleSignal, STILL_TIME } from "../core/auraRender";

interface AuraFieldProps {
  field: AuraFieldModel;
  getAudioTime?: () => number | null;
  className?: string;
}

const MAX_PIXEL_RATIO = 2;
const MAX_PIXELS = 2_400_000;
const DETAIL_STEPS = [DEFAULT_DETAIL, 16_000, 9_000];
const FRAME_BUDGET_MS = 7;
const SAMPLE_FRAMES = 45;
const FADE_SECONDS = 0.7;

export function AuraField({ field, getAudioTime, className }: AuraFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioTimeRef = useRef(getAudioTime);

  useEffect(() => {
    audioTimeRef.current = getAudioTime;
  }, [getAudioTime]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;

    const renderer = createAuraRenderer(field);
    const sample = createAudioSampler(field);
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let previous = 0;
    let time = STILL_TIME;
    let presence = 0;
    let heard: ReturnType<typeof sample> = null;
    let level = 0;
    let spent = 0;
    let counted = 0;
    let ratio = 1;

    const paint = (signal: ReturnType<typeof sample>) => {
      renderer.draw(ctx, { width: canvas.width, height: canvas.height, time, signal, detail: DETAIL_STEPS[level], grainSize: Math.max(1, Math.round(ratio * 0.75)) });
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const delta = previous ? Math.min(0.1, (now - previous) / 1000) : 0;
      previous = now;
      time += delta;
      const current = sample(audioTimeRef.current?.() ?? null);
      if (current) heard = current;
      presence = Math.max(0, Math.min(1, presence + (current ? delta : -delta) / FADE_SECONDS));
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
        time = STILL_TIME;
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

    return () => {
      halt();
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      motionQuery.removeEventListener("change", update);
      renderer.dispose();
      canvas.width = canvas.height = 0;
    };
  }, [field]);

  return <canvas ref={canvasRef} className={className} style={{ display: "block", width: "100%", height: "100%", background: field.surface }} aria-hidden="true" />;
}
