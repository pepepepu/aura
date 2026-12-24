import type { AuraTint } from "../core/auraMorph";
import { HOME_FIELD } from "../core/home";

const VARIABLES: Record<keyof AuraTint, string> = {
  surface: "--bg",
  ink: "--ink",
  inkSoft: "--ink-soft",
  hairline: "--hairline",
  focusRing: "--focus-ring",
  shade: "--shade",
  glow: "--glow",
};

export function tintAtmosphere(tint: AuraTint, settled = true): void {
  const { style } = document.documentElement;
  for (const [name, variable] of Object.entries(VARIABLES)) style.setProperty(variable, tint[name as keyof AuraTint]);
  if (settled) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tint.surface);
}

export function initAtmosphere(): void {
  tintAtmosphere(HOME_FIELD);
}

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
