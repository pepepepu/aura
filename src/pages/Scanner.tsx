import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { gsap } from "gsap";
import { scanRing, toGray } from "../core/scan";
import { HOME, irisTo, reducedMotion } from "../ui/atmosphere";
import { IconBack } from "../ui/Icons";

const MAX_SIDE = 420;

/**
 * Leitor: a câmera procura o anel do código de um pôster ou story
 * e abre o DNA daquela música. Nada sai do aparelho.
 */
export default function Scanner() {
  const navigate = useNavigate();
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const guide = useRef<SVGSVGElement>(null);
  const [status, setStatus] = useState<"starting" | "scanning" | "found" | "denied">("starting");

  useLayoutEffect(() => {
    irisTo(HOME);
    const ctx = gsap.context(() => {
      gsap.from(".scan-guide", { scale: 0.4, rotate: -90, opacity: 0, duration: 1.6, ease: "expo.out" });
      gsap.from(".scan-hint, .stage-bar", { opacity: 0, filter: "blur(8px)", duration: 1.2, delay: 0.4 });
      if (!reducedMotion()) gsap.to(".scan-guide circle", { rotate: 360, transformOrigin: "50% 50%", duration: 24, ease: "none", repeat: -1 });
    }, root);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let alive = true;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

    const tick = () => {
      const v = video.current;
      const g = guide.current;
      if (!alive || !v || !g || v.readyState < 2 || !v.videoWidth) {
        timer = window.setTimeout(tick, 200);
        return;
      }
      // O vídeo cobre a tela (object-fit: cover): converte o guia para pixels do vídeo.
      const screenW = v.clientWidth;
      const screenH = v.clientHeight;
      const cover = Math.max(screenW / v.videoWidth, screenH / v.videoHeight);
      const box = g.getBoundingClientRect();
      const host = v.getBoundingClientRect();
      const gx = (box.left + box.width / 2 - host.left - screenW / 2) / cover + v.videoWidth / 2;
      const gy = (box.top + box.height / 2 - host.top - screenH / 2) / cover + v.videoHeight / 2;
      const gr = (box.width / 2) * 0.94 / cover;

      const down = Math.min(1, MAX_SIDE / Math.max(v.videoWidth, v.videoHeight));
      canvas.width = Math.round(v.videoWidth * down);
      canvas.height = Math.round(v.videoHeight * down);
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const found = scanRing(toGray(img.data, img.width, img.height), { cx: gx * down, cy: gy * down, r: gr * down });

      if (found) {
        setStatus("found");
        navigator.vibrate?.(30);
        gsap
          .timeline({ onComplete: () => navigate(found.kind === "album" ? `/album/${found.id}` : `/dna/${found.id}`) })
          .to(".scan-guide", { scale: 1.15, duration: 0.5, ease: "expo.out" })
          .to(".scan-guide, .scan-hint, video", { opacity: 0, filter: "blur(10px)", duration: 0.6, ease: "power2.in" });
        return;
      }
      timer = window.setTimeout(tick, 160);
    };

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false })
      .then((s) => {
        stream = s;
        if (!alive || !video.current) return s.getTracks().forEach((t) => t.stop());
        video.current.srcObject = s;
        video.current.play().catch(() => undefined);
        setStatus("scanning");
        tick();
      })
      .catch(() => setStatus("denied"));

    return () => {
      alive = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [navigate]);

  return (
    <main ref={root} className="screen scanner">
      <video ref={video} className="scan-video" playsInline muted />
      <nav className="stage-bar">
        <button type="button" className="pill icon-only" onClick={() => navigate("/")} aria-label="Voltar">
          <IconBack />
        </button>
      </nav>
      <svg ref={guide} className="scan-guide" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="49" pathLength={100} strokeDasharray="4 2 1 2" />
      </svg>
      <p className="scan-hint">
        {status === "denied"
          ? "Sem acesso à câmera."
          : status === "found"
            ? "Encontrei."
            : "Encaixe o anel de fora do pôster no círculo."}
      </p>
    </main>
  );
}
