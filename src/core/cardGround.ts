import type { AuraField } from "./aura";
import { prepareAura, STILL_TIME, type PreparedAura } from "./auraRender";
import { hexToOklab, hexToOklch, oklchToHex } from "./color";

interface Spot {
  x: number;
  y: number;
}

const ORDER = ["core", "halo", "veil"] as const;
const TAU = Math.PI * 2;
const RADIUS = 0.6;
const PLACED = 1.1;
const APART = -0.2;
const ORBIT = { least: 0.012, turbulence: 0.09 };
const EBB = { least: 0.6, drift: 1.8 };
const TONE = { radiant: { center: 0.78, keep: 0.86, chroma: 1.14 }, deep: { center: 0.32, keep: 0.6, chroma: 1 } };
const PRESENCE = { core: 0.94, halo: 1.08, veil: 1.08 };
const EDGE = 0.3;
export const GROUND_REACH = 1.24;

const colorsOf = (field: AuraField) => {
  const [core, halo, veil] = ORDER.map((role) => field.layers.find((layer) => layer.role === role) ?? field.layers[0]);
  return { core, halo, veil };
};

export function crossedColors(field: AuraField): Record<(typeof ORDER)[number], string> {
  const { core, halo, veil } = colorsOf(field);
  return { core: halo.color, halo: veil.color, veil: core.color };
}

const rimOf = ({ x, y }: Spot): Spot => {
  const far = Math.max(Math.abs(x), Math.abs(y));
  return far < 0.02 ? { x: -0.5, y: -0.5 } : { x: (x / far) * 0.5, y: (y / far) * 0.5 };
};

const away = ({ x, y }: Spot): Spot => rimOf({ x: 0.5 - x, y: 0.5 - y });

export function groundOf(field: AuraField): PreparedAura {
  const { core, halo, veil } = colorsOf(field);
  const { center, keep, chroma } = TONE[field.polarity];
  const tone = (hex: string) => {
    const { l, c, h } = hexToOklch(hex);
    return hexToOklab(oklchToHex({ l: center + (l - center) * keep, c: c * chroma, h }));
  };
  const first = away(halo);
  const opposite = away(veil);
  const second = first.x * opposite.x + first.y * opposite.y < APART / 2 ? opposite : { x: -first.x, y: -first.y };
  const side = rimOf({ x: second.y - first.y, y: first.x - second.x });
  const spots = { halo: first, veil: second, core: side };
  const seen = new Set<string>();
  const base = prepareAura(field);
  return {
    ...base,
    surface: tone(core.color).map((value, i) => (value + tone(veil.color)[i]) / 2) as PreparedAura["surface"],
    layers: base.layers.map((layer, i) => {
      const { role } = field.layers[i];
      const extra = seen.has(role);
      seen.add(role);
      const spot = extra ? { x: -side.x, y: -side.y } : spots[role];
      const { color } = { core, halo, veil }[extra ? "core" : role];
      return { ...layer, color: tone(color), strength: PRESENCE[role], sway: 0.5, radius: RADIUS / GROUND_REACH, x: 0.5 + spot.x / (PLACED * GROUND_REACH), y: 0.5 + spot.y / (PLACED * GROUND_REACH) };
    }),
  };
}

export function driftGround(settled: PreparedAura, progress: number): { aura: PreparedAura; time: number } {
  const { turbulence, driftSpeed } = settled.motion;
  const orbit = ORBIT.least + ORBIT.turbulence * turbulence;
  const ebb = EBB.least + EBB.drift * driftSpeed;
  return {
    aura: {
      ...settled,
      motion: { ...settled.motion },
      layers: settled.layers.map((layer, i) => {
        const start = (TAU * i) / settled.layers.length;
        const angle = start + TAU * progress;
        return { ...layer, x: layer.x + orbit * (Math.cos(angle) - Math.cos(start)), y: layer.y + orbit * (Math.sin(angle) - Math.sin(start)) };
      }),
    },
    time: STILL_TIME - ebb * Math.sin(Math.PI * progress) ** 2,
  };
}

export function openEdge(aura: PreparedAura, field: AuraField): PreparedAura {
  if (field.polarity === "radiant") return aura;
  const veil = hexToOklab(colorsOf(field).veil.color);
  return { ...aura, surface: aura.surface.map((value, i) => value + (veil[i] - value) * EDGE) as PreparedAura["surface"] };
}
