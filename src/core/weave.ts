import { hashString, seeded } from "./hash";

export interface Weave {
  x: number;
  y: number;
  turn: number;
}

const FILM_RATE = 24;
const HOLDS = [3, 2, 3, 2, 3, 3];
const HOLD_TICKS = HOLDS.reduce((sum, hold) => sum + hold, 0);
const LEAST = 0.4;
const MOST = 1.1;
const TURN = 0.15;
const STRIDE = 0.8;

export function weaveFrame(seconds: number): number {
  const ticks = Math.max(0, Math.floor(seconds * FILM_RATE + 1e-6));
  let index = Math.floor(ticks / HOLD_TICKS) * HOLDS.length;
  let left = ticks % HOLD_TICKS;
  for (const hold of HOLDS) {
    if (left < hold) break;
    left -= hold;
    index++;
  }
  return index;
}

export function weaveAt(name: string, index: number): Weave {
  const random = seeded(hashString(`trama:${name}:${index}`));
  const heading = (hashString(name) % 7) + index * STRIDE + (random() - 0.5) * 0.7;
  const distance = LEAST + (MOST - LEAST) * random();
  return { x: Math.cos(heading) * distance, y: Math.sin(heading) * distance, turn: Math.sin(heading * 0.63 + random()) * TURN };
}
