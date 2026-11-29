import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { currentAtmosphere, reducedMotion } from "./atmosphere";

/**
 * Fundo vivo da busca: anéis finos que respiram devagar, como um DNA
 * ainda sem música. Não reage a batida nenhuma; só existe.
 */
export function AmbientField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    let ink = currentAtmosphere().ink;
    const onAtmosphere = (e: Event) => (ink = (e as CustomEvent<{ ink: string }>).detail.ink);
    window.addEventListener("aura:atmosphere", onAtmosphere);

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
    };
    resize();
    window.addEventListener("resize", resize);

    const intro = { v: 0 };
    gsap.to(intro, { v: 1, duration: 3.2, ease: "power2.out", delay: 0.3 });
    const still = reducedMotion();
    const RINGS = 22;

    const draw = (time: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const portrait = h > w;
      const cx = portrait ? w * 0.5 : w * 0.3;
      const cy = portrait ? h * 0.36 : h * 0.5;
      const base = Math.hypot(w, h) * 0.55;
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1, w / 900);
      const t = still ? 0 : time;
      for (let i = 0; i < RINGS; i++) {
        const k = i / RINGS;
        const reveal = Math.max(0, Math.min(1, intro.v * 1.6 - k * 0.6));
        if (!reveal) continue;
        const r = base * (0.08 + k * 0.92) * (0.96 + 0.04 * Math.sin(t * 0.25 + i * 0.7));
        ctx.globalAlpha = (0.05 + 0.13 * (1 - k)) * reveal;
        ctx.beginPath();
        const a1 = 2 + (i % 4);
        const a2 = 5 + (i % 3);
        for (let s = 0; s <= 160; s++) {
          const a = (s / 160) * Math.PI * 2 * reveal + i * 0.37;
          const wob = 1 + 0.018 * Math.sin(a * a1 + t * 0.35 + i) + 0.01 * Math.sin(a * a2 - t * 0.22);
          const x = cx + Math.cos(a) * r * wob;
          const y = cy + Math.sin(a) * r * wob;
          if (s) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    const tick = (time: number) => draw(time);
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      window.removeEventListener("resize", resize);
      window.removeEventListener("aura:atmosphere", onAtmosphere);
    };
  }, []);

  return <canvas ref={ref} className="ambient" aria-hidden="true" />;
}
