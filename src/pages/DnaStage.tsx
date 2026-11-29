import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { gsap } from "gsap";
import type { Album, Song } from "../core/song";
import { CORE_RADIUS, OUTER_RADIUS, atmosphere, formatDuration, type Dna } from "../core/dna";
import { sectionAt } from "../core/lyrics";
import { coverAt, forgeAlbumDna, forgeDna, loadPalette } from "../services/music";
import { preview } from "../services/preview";
import { canRecordVideo, fileBase, shareFile, shareLink, storyImage, storyVideo, wallpaperImage } from "../services/share";
import { fontsReady, irisTo, reducedMotion } from "../ui/atmosphere";
import { DnaCanvas, type DnaCanvasHandle } from "../ui/DnaCanvas";
import { SplitText } from "../ui/SplitText";
import { IconBack, IconImage, IconLink, IconWallpaper, IconSound, IconSpark, IconVideo } from "../ui/Icons";
import type { Origin } from "./Search";

type Phase = "arrive" | "ready" | "listening" | "forming" | "done";
type Action = "story" | "image" | "wallpaper" | "link";

const LABELS: Record<Action, string> = { story: "Story", image: "Imagem", wallpaper: "Wallpaper", link: "Link" };

/** Nome do ponto da música num instante: a faixa (no álbum) ou o trecho. */
function labelAt(dna: Dna, time: number): string {
  const mark = dna.marks?.find((m) => time >= m.start && time < m.end) ?? dna.marks?.[dna.marks.length - 1];
  return mark ? mark.label : sectionAt(dna.sections, time).kind;
}

interface StageProps {
  song: Song;
  album?: { album: Album; tracks: Song[] };
  origin?: Origin;
  auto: boolean;
  onBack: () => void;
  onAlbum?: (albumId: string) => void;
}

export function DnaStage({ song, album, origin, auto, onBack, onAlbum }: StageProps) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<DnaCanvasHandle>(null);
  const kindRef = useRef<HTMLSpanElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const infoRef = useRef<HTMLParagraphElement>(null);
  const [mark, setMark] = useState<number | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("arrive");
  const [dna, setDna] = useState<Dna | null>(null);
  const [muted, setMuted] = useState(false);
  const [labels, setLabels] = useState<Record<Action, string>>(LABELS);
  const leaving = useRef(false);
  const started = useRef(false);

  // Chegada: a capa voa do resultado até o centro e a cor da música toma a tela.
  useLayoutEffect(() => {
    let alive = true;
    let frame = 0;
    const ctx = gsap.context(() => {
      gsap.set(".stage-head, .stage-panel, .stage-bar", { autoAlpha: 0 });
      const cover = root.current!.querySelector<HTMLElement>(".core-cover")!;
      const flying = document.querySelector<HTMLElement>(".flying-cover");
      const fast = reducedMotion();
      gsap.set(cover, { autoAlpha: 0 });
      // Espera dois quadros: o canvas precisa medir o espaço antes de sabermos
      // o tamanho final da capa no centro.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          const box = cover.getBoundingClientRect();
          if (flying && box.width) {
            // A cópia voa por cima de tudo (inclusive da íris de cor) até o lugar
            // exato da capa no centro; só então a capa de verdade aparece.
            const from = flying.getBoundingClientRect();
            gsap.set(flying, { x: 0, y: 0, left: from.left, top: from.top, width: from.width, height: from.height });
            gsap.to(flying, {
              left: box.left,
              top: box.top,
              width: box.width,
              height: box.height,
              duration: fast ? 0.01 : 1.3,
              ease: "power3.out",
              onComplete: () => {
                gsap.set(cover, { autoAlpha: 1 });
                flying.remove();
              },
            });
          } else {
            gsap.fromTo(cover, { autoAlpha: 0, scale: 0.4, filter: "blur(10px)" }, { autoAlpha: 1, scale: 1, filter: "blur(0px)", duration: 1.6, ease: "power3.out" });
          }
        });
      });
    }, root);

    loadPalette(song).then(async (palette) => {
      if (!alive) return;
      await Promise.all([irisTo(atmosphere(palette), origin, 1.35), fontsReady()]);
      if (!alive) return;
      ctx.add(() => {
        gsap
          .timeline({ defaults: { ease: "expo.out" } })
          .set(".stage-head, .stage-panel, .stage-bar", { autoAlpha: 1 })
          .from(".stage-title .ch", { opacity: 0, scale: 0.7, filter: "blur(12px)", transformOrigin: "50% 70%", duration: 1.5, ease: "power3.out", stagger: 0.035 })
          .from(".stage-artist", { opacity: 0, y: 10, duration: 1 }, "-=1")
          .from(".stage-bar > *", { opacity: 0, scale: 0.6, duration: 0.8, stagger: 0.08 }, "-=0.9")
          .from(gsap.utils.toArray(".stage-panel .reveal"), { opacity: 0, y: 14, duration: 0.9 }, "-=0.8");
      });
      setPhase((p) => (p === "arrive" ? "ready" : p));
    });

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      ctx.revert();
    };
  }, [song, origin]);

  useEffect(() => () => preview.stop(0.6), []);

  const start = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    preview.play(song.previewUrl);
    setPhase("listening");
    const minimum = new Promise((resolve) => setTimeout(resolve, reducedMotion() ? 0 : 1400));
    const job = album
      ? forgeAlbumDna(album.album, album.tracks, (done, total) => {
          if (kindRef.current) kindRef.current.textContent = `ouvindo ${done}/${total}`;
        })
      : forgeDna(song);
    const [result] = await Promise.all([job, minimum]);
    if (leaving.current) return;
    setDna(result);
    setPhase("forming");
  }, [song, album]);

  useEffect(() => {
    if (phase === "ready" && auto) start();
  }, [phase, auto, start]);

  // "Ouvindo": anel girando ao redor da capa.
  useLayoutEffect(() => {
    if (phase !== "listening") return;
    const ctx = gsap.context(() => {
      gsap.fromTo(".listen-ring", { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.9, ease: "expo.out" });
      gsap.to(".listen-ring", { rotate: 360, duration: 3.2, ease: "none", repeat: -1 });
      gsap.to(".core-cover", { scale: 1.06, duration: 1.1, ease: "sine.inOut", yoyo: true, repeat: -1 });
      gsap.fromTo(gsap.utils.toArray(".ticker"), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.8, ease: "expo.out" });
    }, root);
    return () => ctx.revert();
  }, [phase]);

  // Formação: os anéis nascem do centro para fora, no ritmo da prévia.
  useLayoutEffect(() => {
    if (phase !== "forming" || !dna) return;
    const fast = reducedMotion();
    const state = { p: 0 };
    let lastKind = "";
    const ctx = gsap.context(() => {
      gsap
        .timeline({ onComplete: () => setPhase("done") })
        .set(".ticker", { opacity: 1 })
        .to(".listen-ring", { opacity: 0, scale: 1.6, duration: 0.8, ease: "expo.out" }, 0)
        .fromTo(".dna-canvas", { rotate: -40, scale: 0.86 }, { rotate: 0, scale: 1, duration: fast ? 0.01 : 8.2, ease: "power3.out" }, 0)
        .to(
          state,
          {
            p: 1,
            duration: fast ? 0.01 : 7.6,
            ease: "power1.inOut",
            onUpdate: () => {
              canvas.current?.setProgress(state.p);
              const t = state.p * dna.duration;
              const kind = labelAt(dna, t);
              if (timeRef.current) timeRef.current.textContent = formatDuration(t);
              if (kind !== lastKind && kindRef.current) {
                lastKind = kind;
                const el = kindRef.current;
                gsap.fromTo(el, { opacity: 0, filter: "blur(8px)", scale: 0.92 }, { opacity: 1, filter: "blur(0px)", scale: 1, duration: 0.9, ease: "power3.out", overwrite: true });
                el.textContent = kind;
              }
            },
          },
          0.2,
        );
    }, root);
    return () => ctx.revert();
  }, [phase, dna]);

  // Fim: a capa se recolhe e revela o núcleo; as leituras e ações entram.
  useLayoutEffect(() => {
    if (phase !== "done" || !dna) return;
    canvas.current?.setProgress(1);
    const code = { p: 0 };
    const ctx = gsap.context(() => {
      gsap.to(code, { p: 1, duration: reducedMotion() ? 0.01 : 1.8, ease: "power2.inOut", delay: 0.3, onUpdate: () => canvas.current?.setCode(code.p) });
      gsap
        .timeline({ defaults: { ease: "expo.out" } })
        .to(".core-cover", { scale: 0, rotate: 90, opacity: 0, duration: 1.1, ease: "expo.inOut" }, 0)
        .to(gsap.utils.toArray(".ticker"), { opacity: 0, y: -12, duration: 0.6, ease: "expo.in" }, 0)
        .fromTo(".reading", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 1.1, stagger: 0.12 }, 0.4)
        .from(".reading .value .ch", { opacity: 0, scale: 0.8, filter: "blur(8px)", duration: 1.1, ease: "power3.out", stagger: 0.015 }, 0.5)
        .fromTo(".action", { opacity: 0, y: 16, clipPath: "inset(0 50% 0 50% round 999px)" }, { opacity: 1, y: 0, clipPath: "inset(0 0% 0 0% round 999px)", duration: 1.1, stagger: 0.08, clearProps: "clipPath" }, 0.7);
      if (!reducedMotion()) gsap.to(".dna-canvas", { rotate: 360, duration: 420, ease: "none", repeat: -1, delay: 1 });
    }, root);
    return () => ctx.revert();
  }, [phase, dna]);

  const leave = (then: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    preview.stop(0.9);
    gsap
      .timeline({ defaults: { ease: "expo.in" }, onComplete: then })
      .to(".dna-box", { scale: 0.6, rotate: -60, opacity: 0, filter: "blur(12px)", duration: 0.9 }, 0)
      .to(".stage-title .ch", { opacity: 0, scale: 0.85, filter: "blur(10px)", duration: 0.7, ease: "power2.in", stagger: { each: 0.015, from: "end" } }, 0)
      .to(".stage-artist, .stage-panel, .stage-bar", { opacity: 0, y: -12, duration: 0.6 }, 0.05);
  };

  const act = async (action: Action) => {
    if (!dna) return;
    const set = (text: string) => setLabels((l) => ({ ...l, [action]: text }));
    const reset = () => setTimeout(() => set(LABELS[action]), 2200);
    try {
      if (action === "story") {
        if (canRecordVideo()) {
          set("gravando 0%");
          const { blob, ext } = await storyVideo(dna, (p) => set(`gravando ${Math.round(p * 100)}%`));
          set((await shareFile(blob, `${fileBase(dna)}.${ext}`, dna.song.title)) === "shared" ? "pronto" : "baixado");
        } else {
          const blob = await storyImage(dna);
          set((await shareFile(blob, `${fileBase(dna)}-story.png`, dna.song.title)) === "shared" ? "pronto" : "baixado");
        }
      } else if (action === "image") {
        set("…");
        const blob = await storyImage(dna);
        set((await shareFile(blob, `${fileBase(dna)}-story.png`, dna.song.title)) === "shared" ? "pronto" : "baixada");
      } else if (action === "wallpaper") {
        set("…");
        const blob = await wallpaperImage(dna);
        set((await shareFile(blob, `${fileBase(dna)}-wallpaper.png`, dna.song.title)) === "shared" ? "pronto" : "baixado");
      } else {
        set((await shareLink(dna)) === "copied" ? "copiado" : "pronto");
      }
    } catch (error) {
      console.error(error);
      set("falhou");
    }
    reset();
  };

  // Tocar num anel: mostra o trecho (ou a faixa) e o tempo daquele ponto.
  const tap = (r: number) => {
    if (phase !== "done" || !dna) return;
    const spacing = (1 - CORE_RADIUS) / dna.rings.length;
    const index = Math.floor((r - CORE_RADIUS) / spacing);
    if (index < 0 || index >= dna.rings.length) {
      setMark(null);
      setInfo(null);
      return;
    }
    const ring = dna.rings[index];
    setMark(index);
    setInfo(`${labelAt(dna, ring.time)} · ${formatDuration(ring.time)}`);
  };

  useLayoutEffect(() => {
    if (!info) return;
    gsap.fromTo(infoRef.current, { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.7, ease: "power3.out", overwrite: true });
    const circle = root.current?.querySelector(".ring-mark circle");
    if (circle) gsap.fromTo(circle, { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.7, ease: "expo.out", transformOrigin: "50% 50%", overwrite: true });
  }, [info, mark]);

  const toggleSound = () => setMuted(preview.toggleMute());
  const icons: Record<Action, ReactNode> = { story: <IconVideo />, image: <IconImage />, wallpaper: <IconWallpaper />, link: <IconLink /> };
  const readings = dna?.readings ?? [
    { label: "Tom", value: "" },
    { label: "Luz", value: "" },
    { label: "Textura", value: "" },
    { label: "Forma", value: "" },
  ];

  return (
    <main ref={root} className={`screen stage phase-${phase}`}>
      <nav className="stage-bar">
        <button type="button" className="pill icon-only" onClick={() => leave(onBack)} aria-label="Nova busca">
          <IconBack />
        </button>
        {(phase === "listening" || phase === "forming" || phase === "done") && song.previewUrl && (
          <button type="button" className="pill icon-only" onClick={toggleSound} aria-label={muted ? "Ligar som" : "Desligar som"}>
            <IconSound muted={muted} />
          </button>
        )}
      </nav>

      <header className="stage-head">
        <SplitText as="h1" className="stage-title" text={song.title} />
        <p className="stage-artist">{song.artist}</p>
        <div className="stage-meta">
          <p ref={infoRef} className="ring-info" aria-live="polite">
            {info ?? (phase === "done" ? "toque num anel" : "\u00a0")}
          </p>
          {phase === "done" && !album && song.albumId && onAlbum && (
            <button type="button" className="link album-link" onClick={() => leave(() => onAlbum(song.albumId!))}>
              DNA do álbum
            </button>
          )}
        </div>
      </header>

      <DnaCanvas ref={canvas} dna={dna} className="stage-art" onTap={tap}>
        <svg className="ring-mark" viewBox="0 0 100 100" aria-hidden="true">
          {dna && mark !== null && <circle cx="50" cy="50" r={dna.rings[mark].radius * 50 * (0.985 / OUTER_RADIUS)} />}
        </svg>
        <img className="core-cover" src={coverAt(song.cover, 300)} alt="" draggable={false} />
        <svg className="listen-ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="47" pathLength={100} strokeDasharray="22 6 3 6 40 6 3 14" />
        </svg>
      </DnaCanvas>

      <section className="stage-panel" aria-live="polite">
        {phase === "ready" && !auto && (
          <button type="button" className="pill reveal start" onClick={start}>
            <IconSpark /> Revelar
          </button>
        )}
        {(phase === "listening" || phase === "forming") && (
          <p className="ticker">
            <span ref={kindRef} className="tick-kind">
              {phase === "listening" ? "ouvindo" : ""}
            </span>
            <span className="tick-time">
              <span ref={timeRef}>0:00</span>
              {dna ? ` / ${formatDuration(dna.duration)}` : ""}
            </span>
          </p>
        )}
        <dl className="readings">
          {readings.map((r) => (
            <div className="reading" key={r.label}>
              <dt>{r.label}</dt>
              <dd className="value">{r.value ? <SplitText text={r.value} /> : " "}</dd>
            </div>
          ))}
        </dl>
        <div className="actions">
          {(Object.keys(LABELS) as Action[]).map((action) => (
            <button key={action} type="button" className="pill action" onClick={() => act(action)} disabled={phase !== "done"}>
              {icons[action]}
              <span>{labels[action]}</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
