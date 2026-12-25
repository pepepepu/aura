import { APART, HUES, MESSAGES, NEAR, PAIR_EPITHETS, PAIR_NOUNS, VOWS } from "./lexicon";
import { angelNumberOf, AXES_COMPARED, chanceOf, harmonicDistance, quillOf, READING_LIMIT, type Essence, type Relation, type SymbolicReading } from "./symbols";

type Aspect = keyof typeof NEAR;

interface Bond {
  aspect: Aspect;
  gap: number;
  rising: boolean;
}

const JITTER = 0.07;
const SONGS = 2;

function bondsOf(first: Essence, second: Essence): Bond[] {
  const bonds: Bond[] = AXES_COMPARED.map((aspect) => ({ aspect, gap: Math.abs(second.axes[aspect] - first.axes[aspect]) / 2, rising: second.axes[aspect] > first.axes[aspect] }));
  if (first.key && second.key) bonds.push({ aspect: "harmony", gap: harmonicDistance(first.key, second.key) * 0.75, rising: true });
  return bonds;
}

export function readSynastry([first, second]: readonly [Essence, Essence], fused: Essence, { kind }: Relation): SymbolicReading {
  const number = angelNumberOf(fused, SONGS);
  const unheard = !first.heard || !second.heard;
  const ranked = bondsOf(first, second)
    .map((bond) => ({ ...bond, order: bond.gap + chanceOf(fused.seed, bond.aspect) * JITTER }))
    .sort((a, b) => a.order - b.order);
  const nearest = ranked[0];
  const farthest = ranked[ranked.length - 1];
  const ground = unheard ? "color" : (kind === "convergence" ? nearest : farthest).aspect;
  const quill = quillOf(`sinastria:${fused.seed}:${kind}:${ground}`);
  const archetype = quill.title(PAIR_NOUNS[kind], PAIR_EPITHETS[ground]);
  const vows = VOWS[kind];
  const messages = MESSAGES[number];
  const join = (opening: string, closings: readonly string[]): SymbolicReading => {
    const closing = quill.draw("closing", closings, { beside: [archetype, opening], room: READING_LIMIT.synastry - opening.length - 1 });
    return { number, archetype, reading: `${opening} ${closing}` };
  };

  if (unheard) {
    const warmth = Math.abs(first.cover.warmth - second.cover.warmth) / 2;
    const lightness = Math.abs(first.cover.lightness - second.cover.lightness);
    const hues = kind === "convergence" ? HUES.near : warmth > lightness ? HUES.warmth : HUES.lightness;
    return join(quill.draw("opening", hues, { beside: [archetype] }), quill.draw("form", ["laço", "número"]) === "laço" ? vows : messages);
  }

  const apart = APART[farthest.aspect][farthest.rising ? "rising" : "falling"];
  const near = NEAR[nearest.aspect];
  const opening = quill.draw("opening", kind === "convergence" ? near : kind === "contrast" ? apart : quill.draw("side", ["perto", "longe"]) === "perto" ? near : apart, { beside: [archetype] });
  const closings = { laço: vows, vínculo: vows, número: messages, ...(kind === "passage" && near.includes(opening) ? { contraponto: apart } : {}) };
  return join(opening, closings[quill.draw("form", Object.keys(closings)) as keyof typeof closings]!);
}
