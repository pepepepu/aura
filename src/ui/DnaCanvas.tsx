import { forwardRef, useEffect, useImperativeHandle, useRef, type ReactNode } from "react";
import type { Dna } from "../core/dna";
import { drawCore, drawDna } from "../core/render";

export interface DnaCanvasHandle {
  setProgress(progress: number): void;
  canvas(): HTMLCanvasElement | null;
}

/**
 * Canvas que sempre ocupa o maior quadrado possível no espaço que recebe.
 * Anéis prontos ficam guardados num canvas de apoio; a cada quadro só o anel
 * em formação é redesenhado.
 */
export const DnaCanvas = forwardRef<DnaCanvasHandle, { dna: Dna | null; className?: string; children?: ReactNode }>(function DnaCanvas({ dna, className, children }, ref) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef({ progress: 0, cached: 0, size: 0, dpr: 1, cache: null as HTMLCanvasElement | null });
  const dnaRef = useRef(dna);

  const paint = () => {
    const canvas = canvasRef.current;
    const s = state.current;
    const current = dnaRef.current;
    if (!canvas || !s.size) return;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!current) return;
    const px = s.size * s.dpr;
    const frame = { cx: px / 2, cy: px / 2, radius: (px / 2) * 0.985 };
    if (!s.cache || s.cache.width !== px) {
      s.cache = document.createElement("canvas");
      s.cache.width = s.cache.height = px;
      s.cached = 0;
    }
    const total = current.rings.length;
    const complete = Math.floor(Math.min(1, s.progress) * total);
    if (complete < s.cached) {
      s.cache.getContext("2d")!.clearRect(0, 0, px, px);
      s.cached = 0;
    }
    if (complete > s.cached) {
      drawDna(s.cache.getContext("2d")!, current, frame, complete / total, s.cached);
      s.cached = complete;
    }
    drawCore(ctx, current, frame, Math.min(1, s.progress * 12));
    ctx.drawImage(s.cache, 0, 0);
    drawDna(ctx, current, frame, s.progress, complete);
  };

  useImperativeHandle(ref, () => ({
    setProgress(progress: number) {
      state.current.progress = progress;
      paint();
    },
    canvas: () => canvasRef.current,
  }));

  useEffect(() => {
    dnaRef.current = dna;
    state.current.cached = 0;
    state.current.cache = null;
    paint();
  }, [dna]);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;
    const observer = new ResizeObserver(() => {
      const size = Math.floor(Math.min(box.clientWidth, box.clientHeight));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (size === state.current.size && dpr === state.current.dpr) return;
      Object.assign(state.current, { size, dpr, cache: null, cached: 0 });
      canvas.width = canvas.height = size * dpr;
      canvas.style.width = canvas.style.height = `${size}px`;
      box.style.setProperty("--dna-size", `${size}px`);
      paint();
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={boxRef} className={`dna-box ${className ?? ""}`}>
      <canvas
        ref={canvasRef}
        className="dna-canvas" role="img" aria-label={dna ? `DNA de ${dna.song.title}` : "DNA em formação"} />
      {children}
    </div>
  );
});
