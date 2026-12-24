import { gsap } from "gsap";
import type { AuraTint } from "../core/auraMorph";
import { HOME_FIELD } from "../core/home";

export interface Atmosphere {
  background: string;
  ink: string;
}

export const HOME: Atmosphere = { background: HOME_FIELD.surface, ink: HOME_FIELD.ink };

let current: Atmosphere = HOME;

function apply(next: Atmosphere, announce = true): void {
  current = next;
  const root = document.documentElement;
  root.style.setProperty("--bg", next.background);
  root.style.setProperty("--ink", next.ink);
  if (announce) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next.background);
}

export function tintAtmosphere({ surface, ink, inkSoft, hairline, focusRing }: AuraTint, settled: boolean): void {
  if (inFlight) return;
  apply({ background: surface, ink }, settled);
  const root = document.documentElement;
  root.style.setProperty("--ink-soft", inkSoft);
  root.style.setProperty("--hairline", hairline);
  root.style.setProperty("--focus-ring", focusRing);
}

export function initAtmosphere(): void {
  apply(current);
}

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let cancelIris: (() => void) | null = null;
let inFlight: { key: string; promise: Promise<void> } | null = null;

export function irisTo(next: Atmosphere, origin?: { x: number; y: number }, duration = 1.25): Promise<void> {
  const key = `${next.background}${next.ink}`;
  if (inFlight?.key === key) return inFlight.promise;
  if (!inFlight && next.background === current.background && next.ink === current.ink) return Promise.resolve();
  const promise = runIris(next, origin, duration).finally(() => {
    if (inFlight?.promise === promise) inFlight = null;
  });
  inFlight = { key, promise };
  return promise;
}

export function settleAtmosphere(next: Atmosphere): void {
  cancelIris?.();
  inFlight = null;
  apply(next);
}

function runIris(next: Atmosphere, origin: { x: number; y: number } | undefined, duration: number): Promise<void> {
  if (reducedMotion()) {
    apply(next);
    return Promise.resolve();
  }
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? window.innerHeight / 2;
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 8;

  const veil = document.createElement("div");
  veil.className = "iris";
  veil.style.background = next.background;
  veil.style.clipPath = `circle(0px at ${x}px ${y}px)`;
  const halo = document.createElement("div");
  halo.className = "iris-ring";
  halo.style.borderColor = next.ink;
  Object.assign(halo.style, { left: `${x - reach}px`, top: `${y - reach}px`, width: `${reach * 2}px`, height: `${reach * 2}px` });
  document.body.append(veil, halo);

  const state = { r: 0 };
  return new Promise((resolve) => {
    const finish = () => {
      cancelIris = null;
      veil.remove();
      halo.remove();
      resolve();
    };
    const timeline = gsap.timeline({
      onComplete: () => {
        apply(next);
        finish();
      },
    });
    cancelIris = () => {
      timeline.kill();
      finish();
    };
    timeline
      .fromTo(halo, { scale: 0, opacity: 0.9 }, { scale: 1.05, opacity: 0, duration: duration * 1.05, ease: "expo.inOut" }, 0)
      .to(
        state,
        {
          r: reach,
          duration,
          ease: "expo.inOut",
          onUpdate: () => {
            veil.style.clipPath = `circle(${state.r}px at ${x}px ${y}px)`;
          },
        },
        0.06,
      );
  });
}

export function fontsReady(limit = 1800): Promise<void> {
  const fonts = document.fonts;
  if (!fonts) return Promise.resolve();
  return Promise.race([
    Promise.all([fonts.load('400 1em "Libre Caslon Condensed"'), fonts.load('italic 400 1em "Libre Caslon Condensed"')]).then(
      () => undefined,
      () => undefined,
    ),
    new Promise<void>((resolve) => setTimeout(resolve, limit)),
  ]);
}
