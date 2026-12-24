import { coverLights, echoOf, pairRolesOf, RITUAL_SIZE, rolesOf, SYNASTRY_SIZE, type AuraField, type AuraLayer, type AuraLight, type AuraTokens, type CoverSource } from "./aura";
import { HOME_COLORS } from "./homeColors";
import { tintFor } from "./ink";

export interface SlottedCover extends CoverSource {
  slot: number;
}

export interface HomeScene {
  ritual: boolean;
  seats?: number;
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

type Placement = { core: Place; halo: Place; veils: [Place, Place] };

const SETTINGS: Record<"rest" | "search" | "altar" | "meeting", Placement> = {
  rest: {
    core: [0.5, 0.36, 0.44],
    halo: [0.56, 0.46, 0.66],
    veils: [
      [0.12, 0.86, 0.6],
      [0.94, 0.12, 0.52],
    ],
  },
  search: {
    core: [0.86, 0.08, 0.46],
    halo: [0.66, 0.3, 0.66],
    veils: [
      [0.12, 0.74, 0.64],
      [0.9, 0.98, 0.54],
    ],
  },
  altar: {
    core: [0.5, 0.42, 0.46],
    halo: [0.4, 0.5, 0.68],
    veils: [
      [0.92, 0.84, 0.6],
      [0.06, 0.1, 0.52],
    ],
  },
  meeting: {
    core: [0.32, 0.38, 0.46],
    halo: [0.72, 0.46, 0.56],
    veils: [
      [0.5, 1, 0.56],
      [0.96, 0.04, 0.5],
    ],
  },
};

const PHASES = [0.12, 0.45, 0.71, 0.3];
const RHYTHMS = [0.62, 0.7, 0.55, 0.8];

function placeLights(lights: AuraLight[], pair: boolean, { core, halo, veils }: Placement): AuraLayer[] {
  const all = [...lights, echoOf(lights)];
  const roles = pair ? pairRolesOf(all) : rolesOf(all.map(({ color }) => color));
  const free = [...veils];
  return all.map(({ color, weight, track, origin }, i) => {
    const role = roles[i];
    const [x, y, radius] = role === "core" ? core : role === "halo" ? halo : free.shift()!;
    return { key: `luz:${i}`, role, color, weight, depth: i / 5, radius, x, y, phase: PHASES[i], rhythm: RHYTHMS[i], track, origin };
  });
}

export function homeFieldFor(scene: HomeScene): AuraField {
  const covers = scene.ritual ? scene.covers : [];
  const seats = scene.seats ?? RITUAL_SIZE;
  const meeting = scene.ritual && seats === SYNASTRY_SIZE;
  const stage = covers.length / seats;
  const { lights, tokens } = covers.length ? coverLights(covers) : { lights: HOME_LIGHTS, tokens: HOME_TOKENS };
  const placed = lights.map((light) => (covers[light.track] ? { ...light, weight: light.origin === "cover" ? 0.36 : 0.28, track: covers[light.track].slot } : light));
  return {
    ...tokens,
    layers: placeLights(placed, meeting && covers.length === SYNASTRY_SIZE, meeting ? SETTINGS.meeting : scene.ritual ? SETTINGS.altar : scene.searching ? SETTINGS.search : SETTINGS.rest),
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
