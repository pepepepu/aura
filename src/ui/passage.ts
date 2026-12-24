import { gsap } from "gsap";
import { reducedMotion } from "./atmosphere";

export const LEAVE_SECONDS = 0.3;
export const ARRIVE_SECONDS = 0.45;

const TEMPORARY = "opacity,filter,transform,willChange";
const blurred = (radius: number) => `blur(${radius}px)`;

function clear(nodes: HTMLElement[]): void {
  gsap.killTweensOf(nodes);
  gsap.set(nodes, { clearProps: TEMPORARY });
}

export function dissolve(node: HTMLElement, done: () => void, seconds = LEAVE_SECONDS): () => void {
  if (reducedMotion()) {
    done();
    return () => undefined;
  }
  gsap.killTweensOf(node);
  gsap.set(node, { willChange: "opacity, filter" });
  gsap.to(node, { opacity: 0, filter: blurred(9), duration: seconds, ease: "sine.in" });
  const timer = setTimeout(done, seconds * 1000);
  return () => {
    clearTimeout(timer);
    gsap.killTweensOf(node);
  };
}

export function condense(node: HTMLElement, seconds = ARRIVE_SECONDS): void {
  if (reducedMotion()) {
    clear([node]);
    return;
  }
  gsap.killTweensOf(node);
  const started = Number(gsap.getProperty(node, "opacity"));
  const from = started > 0 && started < 1 ? {} : { opacity: 0, filter: blurred(9) };
  gsap.fromTo(node, { willChange: "opacity, filter", ...from }, { opacity: 1, filter: blurred(0), duration: seconds, ease: "power2.out", clearProps: TEMPORARY });
}

export function unfold(root: HTMLElement): () => void {
  const nodes = [...root.querySelectorAll<HTMLElement>("[data-emerge]")];
  if (reducedMotion() || !nodes.length) return () => undefined;
  nodes.forEach((node, i) => {
    if (node.dataset.emerge === "trace") {
      gsap.fromTo(node, { opacity: 0, willChange: "opacity" }, { opacity: 1, duration: 1.4, delay: 0.25, ease: "sine.inOut", clearProps: TEMPORARY });
      return;
    }
    const first = node.dataset.emerge === "first";
    gsap.fromTo(
      node,
      { opacity: 0, y: first ? 0 : 12, filter: blurred(first ? 14 : 8), willChange: "transform, opacity, filter" },
      { opacity: 1, y: 0, filter: blurred(0), duration: first ? 0.9 : 0.6, delay: i * 0.06, ease: "power2.out", clearProps: TEMPORARY },
    );
  });
  return () => clear(nodes);
}
