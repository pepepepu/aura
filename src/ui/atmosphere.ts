import { gsap } from "gsap";
import { inkFor } from "../core/color";

export interface Atmosphere {
  background: string;
  ink: string;
}

const HOME_BG = "#15101f";
export const HOME: Atmosphere = { background: HOME_BG, ink: inkFor(HOME_BG, ["#f1cf8f", "#c9b5ff", "#9fd8ff"]) };

let current: Atmosphere = HOME;
export const currentAtmosphere = () => current;

function apply(next: Atmosphere): void {
  current = next;
  const root = document.documentElement;
  root.style.setProperty("--bg", next.background);
  root.style.setProperty("--ink", next.ink);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next.background);
  window.dispatchEvent(new CustomEvent("aura:atmosphere", { detail: next }));
}

export function initAtmosphere(): void {
  apply(current);
}

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Troca o clima da tela com uma íris: um círculo da nova cor nasce no ponto
 * indicado e cobre tudo, acompanhado de um anel fino que vai na frente.
 * Fundo e texto trocam juntos, então o contraste nunca se perde no meio.
 */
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
    gsap
      .timeline({
        onComplete: () => {
          apply(next);
          veil.remove();
          halo.remove();
          resolve();
        },
      })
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

/** Espera a Instrument Serif carregar, para nenhuma letra trocar de forma no meio da animação. */
export function fontsReady(limit = 1800): Promise<void> {
  const fonts = document.fonts;
  if (!fonts) return Promise.resolve();
  return Promise.race([
    fonts.load('1em "Instrument Serif"').then(() => fonts.ready).then(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, limit)),
  ]);
}
