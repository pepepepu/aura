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
