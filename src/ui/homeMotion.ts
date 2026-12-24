import { gsap } from "gsap";
import { reducedMotion } from "./atmosphere";

const ABOVE = /^(cover|status|tray|mark)/;

const REFINED = /^(list|note|suggestions|mark)/;

interface Snapshot {
  scene: string;
  rects: Map<string, DOMRect>;
  parts: Map<string, { rect: DOMRect; ghost: HTMLElement; scroll: number; within: string | null }>;
}

export interface HomeMotion {
  remember(): void;
  play(): void;
  dispose(): void;
}

const TRAVEL_SECONDS = 0.6;
const ENTER_SECONDS = 0.5;
const EXIT_SECONDS = 0.3;
const REFRESH_SECONDS = 0.24;
const CASCADE_SECONDS = 0.24;
const BLUR = 8;
const TEMPORARY = "opacity,visibility,filter,transform,transformOrigin,width,height,overflow,willChange";
const CLEAR = "blur(0px)";

const blurred = (radius: number) => `blur(${radius}px)`;
const scrollerOf = (node: HTMLElement) => node.querySelector<HTMLElement>(".home-results") ?? node;
const within = (node: Element) => node.parentElement?.closest<HTMLElement>("[data-part]")?.dataset.part ?? null;

export function refines(before: string, now: string, changed: readonly string[]): boolean {
  return before === now && now.startsWith("results") && changed.every((name) => REFINED.test(name));
}

export function createHomeMotion(root: HTMLElement, ghosts: HTMLElement): HomeMotion {
  const touched = new Set<HTMLElement>();
  let snapshot: Snapshot | null = null;

  const scene = () => `${root.dataset.view}:${root.dataset.mode}`;
  const moves = () => root.querySelectorAll<HTMLElement>("[data-move]");
  const parts = () => [...root.querySelectorAll<HTMLElement>("[data-part]")].filter((node) => !ghosts.contains(node));

  const animate = (node: HTMLElement, from: gsap.TweenVars, to: gsap.TweenVars) => {
    touched.add(node);
    gsap.fromTo(
      node,
      { ...from, willChange: "transform, opacity, filter" },
      {
        ...to,
        clearProps: TEMPORARY,
        onComplete: () => {
          touched.delete(node);
        },
      },
    );
  };

  const settle = () => {
    for (const node of touched) {
      gsap.killTweensOf(node);
      gsap.set(node, { clearProps: TEMPORARY });
    }
    touched.clear();
  };

  const travel = (node: HTMLElement, before: DOMRect) => {
    const after = node.getBoundingClientRect();
    if (node.dataset.move === "sheet") {
      if (Math.abs(after.height - before.height) > 1) animate(node, { height: before.height, overflow: "hidden" }, { height: after.height, duration: TRAVEL_SECONDS, ease: "power3.out" });
      return;
    }
    const centered = node.dataset.move === "switch";
    const x = centered ? before.left + before.width / 2 - after.left - after.width / 2 : before.left - after.left;
    const y = before.top - after.top;
    const scale = node.dataset.move === "mark" ? before.height / after.height : 1;
    const wide = node.dataset.move === "form" && Math.abs(before.width - after.width) > 1;
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5 && Math.abs(scale - 1) < 0.01 && !wide) return;
    const blur = scale === 1 ? 0 : 6;
    animate(
      node,
      { x, y, scale, transformOrigin: "0 0", ...(blur ? { filter: blurred(blur) } : {}), ...(wide ? { width: before.width } : {}) },
      { x: 0, y: 0, scale: 1, ...(blur ? { filter: CLEAR } : {}), ...(wide ? { width: after.width } : {}), duration: TRAVEL_SECONDS, ease: "power3.out" },
    );
  };

  const enter = (node: HTMLElement) => {
    const kind = node.dataset.part?.split(":")[0];
    if (kind === "cover") {
      animate(node, { opacity: 0, scale: 1.12, filter: blurred(10) }, { opacity: 1, scale: 1, filter: CLEAR, duration: 0.65, ease: "power2.out" });
      return;
    }
    if (kind === "tray") {
      const line = node.querySelectorAll<HTMLElement>(".slot, .ritual-count, .reveal-button");
      animate(node, { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" });
      line.forEach((step, i) => animate(step, { opacity: 0, y: 10, filter: blurred(BLUR) }, { opacity: 1, y: 0, filter: CLEAR, delay: i * 0.05, duration: 0.45, ease: "power2.out" }));
      return;
    }
    const items = [...node.querySelectorAll<HTMLElement>("[data-item]")];
    if (!items.length) {
      animate(node, { opacity: 0, y: 8, scale: 0.98, filter: blurred(BLUR) }, { opacity: 1, y: 0, scale: 1, filter: CLEAR, duration: ENTER_SECONDS, ease: "sine.inOut" });
      return;
    }
    const step = CASCADE_SECONDS / items.length;
    items.forEach((item, i) => animate(item, { opacity: 0, y: 12, scale: 0.98, filter: blurred(8) }, { opacity: 1, y: 0, scale: 1, filter: CLEAR, delay: i * step, duration: 0.42, ease: "power3.out" }));
  };

  const dissolve = ({ rect, ghost, scroll }: { rect: DOMRect; ghost: HTMLElement; scroll: number }) => {
    const layer = ABOVE.test(ghost.dataset.part ?? "") ? "3" : "0";
    const frame = root.getBoundingClientRect();
    ghost.inert = true;
    delete ghost.dataset.block;
    for (const node of [ghost, ...ghost.querySelectorAll<HTMLElement>("[data-part], [data-move], [data-song], [data-item]")]) {
      for (const name of ["part", "move", "song", "item"]) delete node.dataset[name];
    }
    gsap.set([ghost, ...ghost.querySelectorAll<HTMLElement>("*")], { clearProps: "opacity,filter,transform,willChange" });
    Object.assign(ghost.style, { position: "absolute", inset: "auto", zIndex: layer, margin: "0", left: `${rect.left - frame.left}px`, top: `${rect.top - frame.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    ghosts.append(ghost);
    scrollerOf(ghost).scrollTop = scroll;
    gsap.fromTo(ghost, { opacity: 1, filter: CLEAR, scale: 1, willChange: "transform, opacity, filter" }, { opacity: 0, filter: blurred(BLUR), scale: 0.985, duration: EXIT_SECONDS, ease: "power2.out", onComplete: () => ghost.remove() });
  };

  return {
    remember() {
      root.dataset.arrival = "settled";
      if (reducedMotion()) {
        snapshot = null;
        return;
      }
      if (snapshot) return;
      snapshot = {
        scene: scene(),
        rects: new Map([...moves()].map((node) => [node.dataset.move!, node.getBoundingClientRect()])),
        parts: new Map(
          parts().map((node) => [node.dataset.part!, { rect: node.getBoundingClientRect(), ghost: node.cloneNode(true) as HTMLElement, scroll: scrollerOf(node).scrollTop, within: within(node) }]),
        ),
      };
    },
    play() {
      const before = snapshot;
      snapshot = null;
      if (!before) return;
      const present = parts();
      const names = new Set(present.map((node) => node.dataset.part!));
      const born = present.filter((node) => !before.parts.has(node.dataset.part!));
      const gone = [...before.parts.entries()].filter(([name]) => !names.has(name));
      if (refines(before.scene, scene(), [...born.map((node) => node.dataset.part!), ...gone.map(([name]) => name)])) {
        const marks = born.filter((node) => node.dataset.part!.startsWith("mark"));
        const pages = born.filter((node) => !marks.includes(node));
        for (const node of pages) animate(node, { opacity: 0.35 }, { opacity: 1, duration: REFRESH_SECONDS, ease: "sine.out" });
        if (!pages.length) for (const node of marks) enter(node);
        return;
      }
      const shifted = [...moves()].some((node) => {
        const old = before.rects.get(node.dataset.move!);
        const now = node.getBoundingClientRect();
        return old && (Math.abs(old.left - now.left) > 0.5 || Math.abs(old.top - now.top) > 0.5 || Math.abs(old.height - now.height) > 1);
      });
      if (born.length || gone.length || shifted) {
        settle();
        for (const node of moves()) {
          const old = before.rects.get(node.dataset.move!);
          if (old) travel(node, old);
        }
        const leaving = new Set(gone.map(([name]) => name));
        for (const [, part] of gone) if (part.rect.width && !(part.within && leaving.has(part.within))) dissolve(part);
        const arriving = new Set(born);
        for (const node of born) if (![...arriving].some((other) => other !== node && other.contains(node))) enter(node);
      }
    },
    dispose() {
      settle();
      gsap.killTweensOf([...ghosts.children]);
      ghosts.replaceChildren();
      snapshot = null;
    },
  };
}
