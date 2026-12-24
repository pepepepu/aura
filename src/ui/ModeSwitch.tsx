import { gsap } from "gsap";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { HomeMode } from "../services/home";
import { reducedMotion } from "./atmosphere";

const MODES: { id: HomeMode; label: string }[] = [
  { id: "track", label: "Uma música" },
  { id: "ritual", label: "Ritual de 3" },
];

function reach(group: HTMLElement): { left: number; right: number } | null {
  const label = group.querySelector<HTMLElement>('[aria-pressed="true"] span');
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

  return (
    <div ref={groupRef} className="mode-switch" role="group" aria-label="Modo de leitura" data-move="switch">
      {MODES.map(({ id, label }) => (
        <button key={id} type="button" className="mode-option" aria-pressed={mode === id} onClick={() => onChange(id)}>
          <span>{label}</span>
        </button>
      ))}
      <span ref={lineRef} className="mode-line" aria-hidden="true" />
    </div>
  );
}
