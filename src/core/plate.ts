import type { Aura } from "./aura";
import { hexToOklch } from "./color";
import { ANGEL_NUMBERS } from "./symbols";

export type Figure = "orbit" | "eclipse" | "sun" | "horizon" | "triad";

export interface Plate {
  heading: string;
  field: string;
  numeral: string;
  figure: Figure;
  tilt: number;
  spread: number;
}

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const VIOLET = { from: 288, to: 345 };

function climateOf({ field }: Aura): { name: string; figure: Figure } {
  const { h } = hexToOklch((field.layers.find((layer) => layer.role === "core") ?? field.layers[0]).color);
  const warm = h < 120 || h > VIOLET.to;
  if (field.polarity === "radiant") return warm ? { name: "Campo solar", figure: "sun" } : { name: "Campo lunar", figure: "horizon" };
  if (warm) return { name: "Campo em brasa", figure: "eclipse" };
  return h > VIOLET.from ? { name: "Meia-luz", figure: "horizon" } : { name: "Campo noturno", figure: "orbit" };
}

export function plateOf(aura: Aura): Plate {
  const ritual = aura.kind === "ritual";
  const { name, figure } = climateOf(aura);
  return {
    heading: ritual ? "Ritual · Tríade" : "Aura · Leitura",
    field: name,
    numeral: NUMERALS[ANGEL_NUMBERS.indexOf(aura.symbols.number)],
    figure: ritual ? "triad" : figure,
    tilt: Math.round((aura.field.layers[0].phase - 0.5) * 36),
    spread: Math.round((1 - (aura.relation?.affinity ?? 0.5)) * 60),
  };
}
