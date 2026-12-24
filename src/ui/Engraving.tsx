import { useMemo } from "react";
import { ENGRAVING, engravingOf, STAR, type Stroke } from "../core/engraving";
import type { Plate } from "../core/plate";

const placeOf = ({ drop = 0, turn = 0, x = 0, y = 0, scale = 1 }: Stroke) => `translate(0 ${drop}) rotate(${turn}) translate(${x} ${y}) scale(${scale})`;

export function Star({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="-10 -10 20 20" fill="currentColor" aria-hidden="true">
      <path d={STAR} />
    </svg>
  );
}

export function Engraving({ plate, playing }: { plate: Plate; playing: boolean }) {
  const strokes = useMemo(() => engravingOf(plate), [plate]);
  return (
    <div className="engraving" data-emerge="trace" aria-hidden="true">
      <svg className="engraving-lines" data-weave="gravura" data-playing={playing || undefined} data-figure={plate.figure} viewBox="-1000 -500 2000 1000" fill="none" stroke="currentColor" strokeWidth={ENGRAVING.line}>
        {strokes.map((stroke, i) => (
          <path key={i} className={stroke.star ? "engraving-star" : undefined} d={stroke.d} transform={placeOf(stroke)} />
        ))}
      </svg>
    </div>
  );
}
