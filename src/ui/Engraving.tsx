import type { ReactNode } from "react";
import type { Figure, Plate } from "../core/plate";

const STAR = "M0-10C.9-2.4 2.4-.9 10 0 2.4.9.9 2.4 0 10-.9 2.4-2.4.9-10 0-2.4-.9-.9-2.4 0-10Z";

const starAt = (x: number, y: number, size = 1) => <path className="engraving-star" d={STAR} transform={`translate(${x} ${y}) scale(${size})`} />;

const rays = (count: number, from: number, to: number, start = 0, sweep = 360) =>
  Array.from({ length: count }, (_, i) => {
    const angle = ((start + (sweep * i) / count) * Math.PI) / 180;
    const reach = i % 6 ? to : to + 12;
    return `M${(Math.cos(angle) * from).toFixed(1)} ${(Math.sin(angle) * from).toFixed(1)}L${(Math.cos(angle) * reach).toFixed(1)} ${(Math.sin(angle) * reach).toFixed(1)}`;
  }).join("");

const MERIDIAN = "M0-470V-338M0 338V470";
const RADIUS = 330;

const DRAWINGS: Record<Figure, (plate: Plate) => ReactNode> = {
  orbit: ({ tilt }) => (
    <>
      <circle r={RADIUS} />
      <ellipse rx="176" ry={RADIUS} transform={`rotate(${tilt / 2})`} />
      <g transform={`rotate(${tilt / 3 - 13})`}>
        <ellipse rx="900" ry="214" />
        {starAt(-900, 0, 1.7)}
        <circle cx="636" cy="-151.4" r="7" />
      </g>
      <path d={MERIDIAN} />
    </>
  ),
  eclipse: ({ tilt }) => (
    <>
      <circle r={RADIUS} />
      <g transform={`rotate(${tilt})`}>
        <circle cx="84" r={RADIUS - 24} />
        <circle cx="168" r={RADIUS - 48} />
      </g>
      <g transform={`rotate(${tilt / 4})`}>
        <path d="M-640 0H-352M482 0H640" />
        {starAt(-540, 0, 1.7)}
        <circle cx="570" r="7" />
      </g>
      <path d={MERIDIAN} />
    </>
  ),
  sun: ({ tilt }) => (
    <>
      <circle r={RADIUS - 44} />
      <circle r={RADIUS - 34} />
      <path d={rays(72, RADIUS - 22, RADIUS - 6)} transform={`rotate(${tilt})`} />
      <g transform={`rotate(${tilt / 3})`}>
        <ellipse rx="740" ry="150" />
        {starAt(740, 0, 1.7)}
        <circle cx="-523" cy="-106.1" r="7" />
      </g>
    </>
  ),
  horizon: ({ tilt }) => (
    <>
      {[RADIUS + 90, RADIUS + 26, RADIUS - 38, RADIUS - 102].map((radius) => (
        <path key={radius} d={`M${-radius} 90A${radius} ${radius} 0 0 1 ${radius} 90`} />
      ))}
      <path d="M-640 90H-440M440 90H640" />
      <path d={rays(36, RADIUS + 104, RADIUS + 122, 180, 180)} transform="translate(0 90)" />
      <g transform={`translate(0 90) rotate(${tilt * 1.5 - 62})`}>{starAt(0, 58 - RADIUS - 90, 1.7)}</g>
    </>
  ),
  triad: ({ tilt, spread }) => (
    <>
      <g transform={`rotate(${tilt / 2})`}>
        <circle r={RADIUS} />
        {[0, 120, 240].map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <circle cy={-64 - spread} r={RADIUS - 70 - spread} />
            <circle cy={-RADIUS} r="7" />
          </g>
        ))}
      </g>
      <g transform={`rotate(${tilt / 4})`}>
        <path d="M-640 0H-352M352 0H640" />
        {starAt(-540, 0, 1.7)}
        {starAt(540, 0, 1.7)}
      </g>
    </>
  ),
};

export function Star({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="-10 -10 20 20" fill="currentColor" aria-hidden="true">
      <path d={STAR} />
    </svg>
  );
}

export function Engraving({ plate, playing }: { plate: Plate; playing: boolean }) {
  return (
    <div className="engraving" data-emerge="trace" aria-hidden="true">
      <svg className="engraving-lines" data-playing={playing || undefined} data-figure={plate.figure} viewBox="-1000 -500 2000 1000" fill="none" stroke="currentColor" strokeWidth="0.9">
        {DRAWINGS[plate.figure](plate)}
      </svg>
    </div>
  );
}
