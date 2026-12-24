import { weaveAt, weaveFrame } from "../core/weave";
import { reducedMotion } from "./atmosphere";

export interface WeaveClock {
  still?: boolean;
  request?: (tick: (now: number) => void) => number;
  cancel?: (frame: number) => void;
}

export function weave(
  root: ParentNode,
  { still = reducedMotion(), request = (tick) => requestAnimationFrame(tick), cancel = (frame) => cancelAnimationFrame(frame) }: WeaveClock = {},
): (() => void) | undefined {
  if (still) return undefined;
  const nodes = [...root.querySelectorAll<HTMLElement | SVGElement>("[data-weave]")];
  let shown = -1;
  let frame = 0;

  const tick = (now: number) => {
    frame = request(tick);
    const index = weaveFrame(now / 1000);
    if (index === shown) return;
    shown = index;
    for (const node of nodes) {
      const { x, y, turn } = weaveAt(node.dataset.weave!, index);
      node.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
      node.style.rotate = `${turn.toFixed(3)}deg`;
    }
  };
  frame = request(tick);

  return () => {
    cancel(frame);
    for (const node of nodes) node.style.translate = node.style.rotate = "";
  };
}
