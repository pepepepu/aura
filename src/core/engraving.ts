import type { Figure, Plate } from "./plate";

export interface Stroke {
  d: string;
  star?: boolean;
  drop?: number;
  turn?: number;
  x?: number;
  y?: number;
  scale?: number;
}

export const STAR = "M0-10C.9-2.4 2.4-.9 10 0 2.4.9.9 2.4 0 10-.9 2.4-2.4.9-10 0-2.4-.9-.9-2.4 0-10Z";
export const ENGRAVING = { radius: 330, line: 0.9, opacity: 0.42, turn: 2.4, growth: 0.025 };

const RADIUS = ENGRAVING.radius;
const MERIDIAN = "M0-470V-338M0 338V470";

const ellipse = (rx: number, ry: number) => `M${-rx} 0A${rx} ${ry} 0 1 0 ${rx} 0A${rx} ${ry} 0 1 0 ${-rx} 0Z`;
const circle = (radius: number) => ellipse(radius, radius);
const starAt = (x: number, y = 0, turn = 0, drop = 0): Stroke => ({ d: STAR, star: true, x, y, scale: 1.7, turn, drop });
const bead = (x: number, y = 0, turn = 0): Stroke => ({ d: circle(7), x, y, turn });

const rays = (count: number, from: number, to: number, start = 0, sweep = 360) =>
  Array.from({ length: count }, (_, i) => {
    const angle = ((start + (sweep * i) / count) * Math.PI) / 180;
    const reach = i % 6 ? to : to + 12;
    return `M${(Math.cos(angle) * from).toFixed(1)} ${(Math.sin(angle) * from).toFixed(1)}L${(Math.cos(angle) * reach).toFixed(1)} ${(Math.sin(angle) * reach).toFixed(1)}`;
  }).join("");

const DRAWINGS: Record<Figure, (plate: Plate) => Stroke[]> = {
  orbit: ({ tilt }) => {
    const turn = tilt / 3 - 13;
    return [{ d: circle(RADIUS) }, { d: ellipse(176, RADIUS), turn: tilt / 2 }, { d: ellipse(900, 214), turn }, starAt(-900, 0, turn), bead(636, -151.4, turn), { d: MERIDIAN }];
  },
  eclipse: ({ tilt }) => [
    { d: circle(RADIUS) },
    { d: circle(RADIUS - 24), turn: tilt, x: 84 },
    { d: circle(RADIUS - 48), turn: tilt, x: 168 },
    { d: "M-640 0H-352M482 0H640", turn: tilt / 4 },
    starAt(-540, 0, tilt / 4),
    bead(570, 0, tilt / 4),
    { d: MERIDIAN },
  ],
  sun: ({ tilt }) => [
    { d: circle(RADIUS - 44) },
    { d: circle(RADIUS - 34) },
    { d: rays(72, RADIUS - 22, RADIUS - 6), turn: tilt },
    { d: ellipse(740, 150), turn: tilt / 3 },
    starAt(740, 0, tilt / 3),
    bead(-523, -106.1, tilt / 3),
  ],
  horizon: ({ tilt }) => [
    ...[RADIUS + 90, RADIUS + 26, RADIUS - 38, RADIUS - 102].map((radius) => ({ d: `M${-radius} 0A${radius} ${radius} 0 0 1 ${radius} 0`, drop: 90 })),
    { d: "M-640 0H-440M440 0H640", drop: 90 },
    { d: rays(36, RADIUS + 104, RADIUS + 122, 180, 180), drop: 90 },
    starAt(0, 58 - RADIUS - 90, tilt * 1.5 - 62, 90),
  ],
  vesica: ({ tilt, spread }) => {
    const turn = tilt / 5;
    const reach = 96 + spread * 1.7;
    const crossing = Math.sqrt(RADIUS ** 2 - reach ** 2);
    return [
      { d: circle(RADIUS), turn, x: -reach },
      { d: circle(RADIUS), turn, x: reach },
      { d: ellipse(RADIUS, 74), turn, x: -reach },
      { d: ellipse(RADIUS, 74), turn, x: reach },
      bead(-reach - RADIUS, 0, turn),
      bead(reach + RADIUS, 0, turn),
      starAt(0, -crossing, turn),
    ];
  },
  triad: ({ tilt, spread }) => [
    { d: circle(RADIUS) },
    ...[0, 120, 240].flatMap((angle) => [{ d: circle(RADIUS - 70 - spread), turn: tilt / 2 + angle, y: -64 - spread }, bead(0, -RADIUS, tilt / 2 + angle)]),
    { d: "M-640 0H-352M352 0H640", turn: tilt / 4 },
    starAt(-540, 0, tilt / 4),
    starAt(540, 0, tilt / 4),
  ],
};

export const engravingOf = (plate: Plate): Stroke[] => DRAWINGS[plate.figure](plate);

export const VERSO = { frame: { x: 478, y: 898 }, inner: { x: 456, y: 876 }, medallion: 292, seal: 750 };

const flips = [1, -1];
const corners = flips.flatMap((x) => flips.map((y) => ({ x, y })));

function versoFrame(): string {
  const { x, y } = VERSO.inner;
  const cut = 62;
  return `M${-x + cut} ${-y}H${x - cut}A${cut} ${cut} 0 0 0 ${x} ${-y + cut}V${y - cut}A${cut} ${cut} 0 0 0 ${x - cut} ${y}H${-x + cut}A${cut} ${cut} 0 0 0 ${-x} ${y - cut}V${-y + cut}A${cut} ${cut} 0 0 0 ${-x + cut} ${-y}Z`;
}

const SIDE_STARS: Record<1 | 2 | 3, readonly (readonly [number, number])[]> = {
  1: [[334, 560]],
  2: [
    [286, 604],
    [382, 516],
  ],
  3: [
    [262, 634],
    [334, 560],
    [406, 486],
  ],
};

export function versoOf({ figure }: Plate): Stroke[] {
  const { frame, inner, medallion } = VERSO;
  const bodies = figure === "triad" ? 3 : figure === "vesica" ? 2 : 1;
  const dome = (radius: number, side: number) => `M${-radius} ${-side * inner.y}A${radius} ${radius} 0 0 ${side > 0 ? 0 : 1} ${radius} ${-side * inner.y}`;
  const wing = (radius: number, side: number) => `M${side * inner.x} ${-radius}A${radius} ${radius} 0 0 ${side > 0 ? 0 : 1} ${side * inner.x} ${radius}`;
  const small = (x: number, y: number, size = 1): Stroke => ({ d: STAR, star: true, x, y, scale: size });
  const orbits = [[546], [546, 470], [546, 494, 442]][bodies - 1];
  return [
    { d: `M${-frame.x} ${-frame.y}H${frame.x}V${frame.y}H${-frame.x}Z` },
    { d: versoFrame() },
    ...corners.map(({ x, y }) => small(x * (inner.x - 6), y * (inner.y - 6), 1.5)),
    ...flips.flatMap((side): Stroke[] => [
      { d: dome(214, side) },
      { d: dome(226, side) },
      { d: rays(36, 238, 256, side > 0 ? 0 : 180, 180), y: -side * inner.y },
      { d: dome(330, side) },
      { d: wing(96, side) },
      { d: wing(108, side) },
      small(side * (inner.x - 44), 0, 1.3),
      small(0, side * 546, 1.9),
      { d: `M0 ${side * 524}V${side * (medallion + 44)}` },
      { d: `M${side * (medallion + 34)} 0H${side * (inner.x - 110)}` },
    ]),
    { d: circle(medallion) },
    { d: circle(medallion + 10) },
    { d: rays(96, medallion + 18, medallion + 30) },
    ...orbits.map((reach) => ({ d: ellipse(medallion + 44, reach) })),
    { d: `M0-546L${inner.x} 0L0 546L${-inner.x} 0Z` },
    ...corners.flatMap(({ x, y }) => SIDE_STARS[bodies].map(([dx, dy], i) => small(x * dx, y * dy, i % 2 ? 0.8 : 1.2))),
  ];
}
