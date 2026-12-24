import { coverLights, type AuraField, type AuraLayer, type AuraLight, type AuraTokens, type CoverSource } from "./aura";
import { HOME_COLORS } from "./homeColors";
import { tintFor } from "./ink";

export interface SlottedCover extends CoverSource {
  slot: number;
}

export interface HomeScene {
  ritual: boolean;
  searching: boolean;
  covers: SlottedCover[];
}

type Place = [x: number, y: number, radius: number];

const HOME_LIGHTS: AuraLight[] = HOME_COLORS.lights.map((color, i) => ({ color, weight: [0.4, 0.34, 0.26][i], track: -1, origin: "derived" }));

const HOME_TOKENS: AuraTokens = {
  polarity: "deep",
  surface: HOME_COLORS.surface,
  ...tintFor([...HOME_COLORS.lights, HOME_COLORS.surface]),
};

const SETTINGS: Record<"rest" | "search" | "altar", Place[]> = {
  rest: [
    [0.62, 0.3, 0.6],
    [0.2, 0.62, 0.62],
    [0.86, 0.84, 0.56],
    [0.3, 0.98, 0.34],
  ],
  search: [
    [0.88, 0.12, 0.6],
    [0.14, 0.34, 0.6],
    [0.62, 0.9, 0.62],
    [0.02, 0.96, 0.4],
  ],
  altar: [
    [0.26, 0.24, 0.62],
    [0.84, 0.46, 0.6],
    [0.36, 0.88, 0.6],
    [0.9, 0.98, 0.42],
  ],
};

const PHASES = [0.12, 0.45, 0.71, 0.3];
const RHYTHMS = [0.62, 0.7, 0.55, 0.8];

function placeLights(lights: AuraLight[], places: Place[]): AuraLayer[] {
  const echo: AuraLight = { ...lights[0], weight: lights[0].weight * 0.5, origin: "derived" };
  return [...lights, echo].map(({ color, weight, track, origin }, i) => {
    const [x, y, radius] = places[i];
    return { key: `luz:${i}`, color, weight, depth: i / 5, radius, x, y, phase: PHASES[i], rhythm: RHYTHMS[i], track, origin };
  });
}

export function homeFieldFor(scene: HomeScene): AuraField {
  const covers = scene.ritual ? scene.covers : [];
  const stage = covers.length / 3;
  const { lights, tokens } = covers.length ? coverLights(covers) : { lights: HOME_LIGHTS, tokens: HOME_TOKENS };
  const placed = lights.map((light) => (covers[light.track] ? { ...light, weight: light.origin === "cover" ? 0.36 : 0.28, track: covers[light.track].slot } : light));
  return {
    ...tokens,
    layers: placeLights(placed, scene.ritual ? SETTINGS.altar : scene.searching ? SETTINGS.search : SETTINGS.rest),
    motion: {
      breathRate: 0.08 + 0.03 * stage,
      driftSpeed: (scene.searching ? 0.16 : 0.26) + (scene.ritual ? 0.06 : 0) + 0.2 * stage,
      turbulence: (scene.ritual ? 0.4 : 0.32) + 0.12 * stage,
      glow: (scene.searching ? 0.5 : 0.7) + 0.15 * stage,
      grain: 0.6,
    },
    frames: [],
    frameRate: 20,
  };
}

export const HOME_FIELD: AuraField = homeFieldFor({ ritual: false, searching: false, covers: [] });
