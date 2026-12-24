import { useEffect, useLayoutEffect, useRef, type Ref } from "react";
import type { AuraField } from "../core/aura";
import { reducedMotion } from "./atmosphere";
import { createInterlude, type Interlude } from "./interlude";

interface RevealInterludeProps {
  ref?: Ref<HTMLDivElement>;
  bodies: number;
  field: AuraField | null;
  hues: readonly string[];
  ready: boolean;
  onFused: () => void;
}

export function RevealInterlude({ ref, bodies, field, hues, ready, onFused }: RevealInterludeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const interludeRef = useRef<Interlude | null>(null);
  const fusedRef = useRef(onFused);

  useEffect(() => {
    fusedRef.current = onFused;
  }, [onFused]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    const interlude = createInterlude({ canvas, still: reducedMotion(), onFused: () => fusedRef.current() });
    interludeRef.current = interlude;
    const observer = new ResizeObserver(() => interlude.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1));
    observer.observe(canvas);
    interlude.start();
    return () => {
      interludeRef.current = null;
      observer.disconnect();
      interlude.dispose();
    };
  }, []);

  useLayoutEffect(() => {
    interludeRef.current?.feed({ bodies, field, hues });
  }, [bodies, field, hues]);

  useEffect(() => {
    if (ready) interludeRef.current?.ready();
  }, [ready]);

  useEffect(() => {
    const occupied = (event: Event) => event.defaultPrevented || (event.target instanceof Element && event.target.closest("button, a, input") !== null);
    const touch = (event: MouseEvent) => {
      if (!occupied(event)) interludeRef.current?.hurry();
    };
    const press = (event: KeyboardEvent) => {
      if ((event.key !== "Enter" && event.key !== " ") || event.repeat || occupied(event)) return;
      event.preventDefault();
      interludeRef.current?.hurry();
    };
    document.addEventListener("click", touch);
    document.addEventListener("keydown", press);
    return () => {
      document.removeEventListener("click", touch);
      document.removeEventListener("keydown", press);
    };
  }, []);

  return (
    <div ref={ref} className="interlude" aria-hidden="true">
      <canvas ref={canvasRef} data-bodies={bodies} />
    </div>
  );
}
