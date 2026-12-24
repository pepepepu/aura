import { buildCoverField, settleLayers, type AuraField, type CoverSource } from "./aura";
import { HOME_COLORS } from "./homeColors";

export const HOME_SCRIM = 0.42;

const TOKENS = { ...HOME_COLORS, control: HOME_COLORS.ink, scrim: HOME_SCRIM };

const NIGHT = [
  { color: "#c2703a", weight: 0.26, depth: 0, radius: 0.6, x: 0.24, y: 0.78, phase: 0.12, rhythm: 0.62 },
  { color: "#8c3a50", weight: 0.24, depth: 0.15, radius: 0.58, x: 0.76, y: 0.62, phase: 0.45, rhythm: 0.7 },
  { color: "#5a3c86", weight: 0.22, depth: 0.3, radius: 0.56, x: 0.3, y: 0.24, phase: 0.71, rhythm: 0.55 },
  { color: "#d99a55", weight: 0.12, depth: 0.6, radius: 0.4, x: 0.62, y: 0.92, phase: 0.33, rhythm: 0.8 },
  { color: "#36497f", weight: 0.16, depth: 0.45, radius: 0.5, x: 0.82, y: 0.16, phase: 0.9, rhythm: 0.6 },
];

export const HOME_FIELD: AuraField = {
  ...TOKENS,
  layers: settleLayers(
    NIGHT.map((layer) => ({ ...layer, track: 0, origin: "derived" as const })),
    TOKENS,
  ),
  motion: { breathRate: 0.07, driftSpeed: 0.16, turbulence: 0.24, glow: 0.42, grain: 0.22 },
  frames: [],
  frameRate: 20,
};

export function homeFieldFor(covers: CoverSource[]): AuraField {
  if (!covers.length) return HOME_FIELD;
  const stage = covers.length / 3;
  return buildCoverField(covers, TOKENS, {
    breathRate: 0.07 + 0.03 * stage,
    driftSpeed: 0.16 + 0.3 * stage,
    turbulence: 0.24 + 0.2 * stage,
    glow: 0.45 + 0.35 * stage,
    grain: 0.22,
  });
}
