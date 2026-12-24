import type { AuraField } from "../core/aura";
import { createInterludeRenderer, fusedAt, STILL_SCENE, stopFrame, type InterludeRenderer } from "../core/interludeRender";

export interface InterludeSource {
  bodies: number;
  field: AuraField | null;
  hues: readonly string[];
}

export interface InterludeOptions {
  canvas: HTMLCanvasElement;
  still: boolean;
  onFused: () => void;
  readInk?: () => string;
  renderer?: InterludeRenderer;
  request?: (tick: (now: number) => void) => number;
  cancel?: (frame: number) => void;
}

const MAX_PIXELS = 1_600_000;
const MAX_RATIO = 1.5;
const MAX_STEP = 0.1;
const FADE_STEPS = 6;
const SETTLE_SECONDS = 0.7;
const HURRIED_PACE = 6;

const inkOfPage = () => getComputedStyle(document.documentElement).getPropertyValue("--ink").trim();

export function createInterlude({
  canvas,
  still,
  onFused,
  readInk = inkOfPage,
  renderer = createInterludeRenderer(),
  request = (tick) => requestAnimationFrame(tick),
  cancel = (frame) => cancelAnimationFrame(frame),
}: InterludeOptions) {
  const ctx = canvas.getContext("2d");
  let source: InterludeSource = { bodies: 1, field: null, hues: [] };
  let frame = 0;
  let previous = 0;
  let time = 0;
  let readyAt: number | null = null;
  let drawn = -1;
  let lit = 0;
  let ratio = 1;
  let over = false;
  let pace = 1;
  let origin: { field: AuraField; hues: readonly string[]; since: number } | null = null;

  const paint = () => {
    if (!ctx || !canvas.width || !canvas.height) return;
    const scene = still ? STILL_SCENE : { time, readyAt };
    renderer.draw(ctx, { ...source, ...scene, origin: origin && { ...origin, share: (time - origin.since) / SETTLE_SECONDS }, width: canvas.width, height: canvas.height, ratio, ink: readInk() });
    if (source.field) lit = still ? FADE_STEPS : Math.min(FADE_STEPS, lit + 1);
    canvas.style.opacity = String(source.field ? lit / FADE_STEPS : 1);
  };

  const halt = () => {
    if (frame) cancel(frame);
    frame = 0;
  };

  const finish = () => {
    if (over) return;
    over = true;
    halt();
    onFused();
  };

  const tick = (now: number) => {
    frame = request(tick);
    time += previous ? Math.min(MAX_STEP, (now - previous) / 1000) * pace : 0;
    previous = now;
    const fused = readyAt !== null && time >= fusedAt(readyAt);
    const { index } = stopFrame(time);
    if (index !== drawn || fused) {
      drawn = index;
      paint();
    }
    if (fused) finish();
  };

  return {
    resize(width: number, height: number, density: number) {
      ratio = Math.min(MAX_RATIO, density, Math.sqrt(MAX_PIXELS / Math.max(1, width * height)));
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      paint();
    },
    feed(next: InterludeSource) {
      if (!still && lit && source.field && next.field && source.field !== next.field) origin = { field: source.field, hues: source.hues, since: time };
      source = next;
      if (still) paint();
    },
    start() {
      if (!still && !frame && !over) frame = request(tick);
    },
    ready() {
      if (still) finish();
      else readyAt ??= time;
    },
    hurry() {
      if (readyAt !== null) pace = HURRIED_PACE;
    },
    dispose() {
      over = true;
      halt();
      renderer.dispose();
      canvas.width = canvas.height = 0;
    },
  };
}

export type Interlude = ReturnType<typeof createInterlude>;
