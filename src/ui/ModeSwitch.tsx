import { gsap } from "gsap";
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import type { HomeMode } from "../services/home";
import { reducedMotion } from "./atmosphere";

const MODES: { id: HomeMode; label: string }[] = [
  { id: "track", label: "Uma música" },
  { id: "synastry", label: "Sinastria" },
  { id: "ritual", label: "Ritual de 3" },
];

function reach(group: HTMLElement): { left: number; right: number } | null {
  const label = group.querySelector<HTMLElement>('[aria-selected="true"] span');
  if (!label) return null;
  const left = label.offsetLeft;
  return { left, right: group.clientWidth - left - label.offsetWidth };
}

export function ModeSwitch({ mode, onChange }: { mode: HomeMode; onChange: (mode: HomeMode) => void }) {
  const groupRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const placedRef = useRef(false);

  useLayoutEffect(() => {
    const line = lineRef.current;
    const target = groupRef.current && reach(groupRef.current);
    if (!line || !target) return;
    gsap.killTweensOf(line);
    if (!placedRef.current || reducedMotion()) {
      gsap.set(line, target);
    } else {
      const forward = target.left > line.offsetLeft;
      gsap.to(line, { left: target.left, duration: forward ? 0.6 : 0.4, ease: "power3.out" });
      gsap.to(line, { right: target.right, duration: forward ? 0.4 : 0.6, ease: "power3.out" });
    }
    placedRef.current = true;
  }, [mode]);

  useEffect(() => {
    const group = groupRef.current;
    const line = lineRef.current;
    if (!group || !line) return;
    const observer = new ResizeObserver(() => {
      const target = reach(group);
      if (!target) return;
      gsap.killTweensOf(line);
      gsap.set(line, target);
    });
    observer.observe(group);
    return () => {
      observer.disconnect();
      gsap.killTweensOf(line);
    };
  }, []);

  const walk = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = MODES.findIndex(({ id }) => id === mode);
    const steps: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: MODES.length - 1 };
    const next = steps[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const { id } = MODES[(next + MODES.length) % MODES.length];
    onChange(id);
    groupRef.current?.querySelector<HTMLElement>(`[data-mode="${id}"]`)?.focus({ preventScroll: true });
  };

  return (
    <div ref={groupRef} className="mode-switch" role="tablist" aria-label="Modo de leitura" data-move="switch" onKeyDown={walk}>
      {MODES.map(({ id, label }) => (
        <button key={id} type="button" role="tab" className="mode-option" aria-selected={mode === id} aria-controls="home-panel" tabIndex={mode === id ? 0 : -1} data-mode={id} onClick={() => onChange(id)}>
          <span>{label}</span>
        </button>
      ))}
      <span ref={lineRef} className="mode-line" aria-hidden="true" />
    </div>
  );
}
