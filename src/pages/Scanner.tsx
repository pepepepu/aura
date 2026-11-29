import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { gsap } from "gsap";
import { scanRing, toGray } from "../core/scan";
import { HOME, irisTo, reducedMotion } from "../ui/atmosphere";
import { IconBack, IconCamera } from "../ui/Icons";

type Status = "idle" | "starting" | "scanning" | "found" | "denied" | "nocamera" | "failed" | "insecure" | "unsupported";

const MAX_SIDE = 420;
/** A busca de cada quadro é dividida em fatias para a tela não engasgar. */
const SLICES = 3;

/**
 * Leitor: a câmera procura o anel do código de um pôster ou story
 * e abre o DNA daquela música. Nada sai do aparelho.
 */
export default function Scanner() {
  const navigate = useNavigate();
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const guide = useRef<SVGSVGElement>(null);
  const [status, setStatus] = useState<Status>(() => (!window.isSecureContext ? "insecure" : typeof navigator.mediaDevices?.getUserMedia === "function" ? "idle" : "unsupported"));
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef(0);
  const alive = useRef(true);

  useLayoutEffect(() => {
    irisTo(HOME);
    const ctx = gsap.context(() => {
      gsap.from(".scan-guide", { scale: 0.4, rotate: -90, opacity: 0, duration: 1.6, ease: "expo.out" });
      gsap.fromTo(".scan-hint, .scan-start", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 1.2, delay: 0.4 });
      if (!reducedMotion()) gsap.to(".scan-guide circle", { rotate: 360, transformOrigin: "50% 50%", duration: 24, ease: "none", repeat: -1 });
    }, root);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const scanLoop = () => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    let part = 0;
    const tick = () => {
      const v = video.current;
      const g = guide.current;
      if (!alive.current) return;
      if (!v || !g || v.readyState < 2 || !v.videoWidth) {
        timer.current = window.setTimeout(tick, 200);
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
      const gr = ((box.width / 2) * 0.94) / cover;

      const down = Math.min(1, MAX_SIDE / Math.max(v.videoWidth, v.videoHeight));
      canvas.width = Math.round(v.videoWidth * down);
      canvas.height = Math.round(v.videoHeight * down);
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const found = scanRing(toGray(img.data, img.width, img.height), { cx: gx * down, cy: gy * down, r: gr * down }, part, SLICES);
      part = (part + 1) % SLICES;

      if (found) {
        setStatus("found");
        navigator.vibrate?.(30);
        gsap
          .timeline({ onComplete: () => navigate(found.kind === "album" ? `/album/${found.id}` : `/dna/${found.id}`) })
          .to(".scan-guide", { scale: 1.15, duration: 0.5, ease: "expo.out" })
          .to(".scan-guide, .scan-hint, video", { opacity: 0, filter: "blur(10px)", duration: 0.6, ease: "power2.in" });
        return;
      }
      timer.current = window.setTimeout(tick, 160);
    };
    tick();
  };

  /**
   * Pede a câmera a partir de um toque: o iOS e vários navegadores só mostram
   * o pedido de permissão assim, e só em endereços seguros (HTTPS).
   */
  const open = async () => {
    setStatus("starting");
    const tries: MediaStreamConstraints[] = [
      { video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false },
      { video: true, audio: false },
    ];
    let lastError: unknown = null;
    for (const constraints of tries) {
      try {
        const s = await navigator.mediaDevices.getUserMedia(constraints);
        if (!alive.current) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
        const v = video.current!;
        v.setAttribute("playsinline", "");
        v.muted = true;
        v.srcObject = s;
        await v.play().catch(() => undefined);
        setStatus("scanning");
        gsap.fromTo(v, { opacity: 0 }, { opacity: 0.85, duration: 1, ease: "power2.out" });
        scanLoop();
        return;
      } catch (error) {
        lastError = error;
        const name = (error as DOMException).name;
        if (name === "NotAllowedError" || name === "SecurityError") break;
      }
    }
    const name = (lastError as DOMException | null)?.name;
    setStatus(name === "NotAllowedError" || name === "SecurityError" ? "denied" : name === "NotFoundError" ? "nocamera" : "failed");
  };

  const hint: Record<Status, string> = {
    idle: "Encaixe o anel de fora do DNA no círculo.",
    starting: "Abrindo a câmera…",
    scanning: "Encaixe o anel de fora do DNA no círculo.",
    found: "Encontrei.",
    denied: "A câmera foi bloqueada. Libere o acesso nas configurações do navegador e tente de novo.",
    nocamera: "Nenhuma câmera encontrada neste aparelho.",
    failed: "Não consegui abrir a câmera.",
    insecure: "A câmera só abre em endereço seguro (https).",
    unsupported: "Este navegador não dá acesso à câmera.",
  };
  const canAsk = status === "idle" || status === "denied" || status === "failed";

  return (
    <main ref={root} className="screen scanner">
      <video ref={video} className="scan-video" playsInline muted autoPlay />
      <nav className="stage-bar">
        <button type="button" className="pill icon-only" onClick={() => navigate("/")} aria-label="Voltar">
          <IconBack />
        </button>
      </nav>
      <svg ref={guide} className="scan-guide" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="49" pathLength={100} strokeDasharray="4 2 1 2" />
      </svg>
      <div className="scan-foot">
        <p className="scan-hint" aria-live="polite">
          {hint[status]}
        </p>
        {canAsk && (
          <button type="button" className="pill scan-start" onClick={open}>
            <IconCamera /> {status === "idle" ? "Abrir câmera" : "Tentar de novo"}
          </button>
        )}
      </div>
    </main>
  );
}
