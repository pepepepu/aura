import type { Aura } from "./aura";
import { hexToOklch } from "./color";
import { ANGEL_NUMBERS } from "./symbols";

export type Figure = "orbit" | "eclipse" | "sun" | "horizon" | "vesica" | "triad";

export interface Plate {
  numeral: string;
  figure: Figure;
  tilt: number;
  spread: number;
}

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const VIOLET = { from: 288, to: 345 };

function climateOf({ field }: Aura): Figure {
  const { h } = hexToOklch((field.layers.find((layer) => layer.role === "core") ?? field.layers[0]).color);
  const warm = h < 120 || h > VIOLET.to;
  if (field.polarity === "radiant") return warm ? "sun" : "horizon";
  if (warm) return "eclipse";
  return h > VIOLET.from ? "horizon" : "orbit";
}

export function plateOf(aura: Aura): Plate {
  return {
    numeral: NUMERALS[ANGEL_NUMBERS.indexOf(aura.symbols.number)],
    figure: aura.kind === "ritual" ? "triad" : aura.kind === "synastry" ? "vesica" : climateOf(aura),
    tilt: Math.round((aura.field.layers[0].phase - 0.5) * 36),
    spread: Math.round((1 - (aura.relation?.affinity ?? 0.5)) * 60),
  };
}
