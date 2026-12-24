import { gsap } from "gsap";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Aura } from "../core/aura";
import { VIDEO_SECONDS, type CardFace, type VideoMode } from "../core/cardLayout";
import type { CardRenderer } from "../core/cardRender";
import type { Song } from "../core/song";
import { createCardStage, prepareCard, type CardStage } from "../services/card";
import { createShareFlow, fileNameOf, sharesFiles, videoFormat, type ShareFlow, type ShareMode, type ShareState } from "../services/share";
import { reducedMotion } from "./atmosphere";
import { condense } from "./passage";

interface ShareSheetProps {
  aura: Aura;
  songs: readonly Song[];
  hues?: readonly string[];
  onClose: () => void;
}

interface ShareActionsProps {
  state: ShareState;
  flow: Pick<ShareFlow, "video" | "setMode" | "setFace" | "setVideoMode" | "act" | "interrupt">;
  ready: boolean;
  shares: boolean;
}

const MODES: { id: ShareMode; label: string }[] = [
  { id: "image", label: "Imagem" },
  { id: "video", label: "Vídeo" },
];

const SIDES: { id: CardFace; label: string }[] = [
  { id: "front", label: "Frente" },
  { id: "back", label: "Verso" },
];

const VERSIONS: { id: VideoMode; label: string }[] = [
  { id: "front", label: "Só frente" },
  { id: "flip", label: "Com verso" },
];

const secondsOf = (videoMode: VideoMode) => VIDEO_SECONDS[videoMode].toLocaleString("pt-BR");

const otherSide = (face: CardFace): CardFace => (face === "front" ? "back" : "front");

function actionOf({ mode, face, phase, videoUrl }: ShareState, shares: boolean): string {
  if (phase === "rendering") return "Gerando…";
  if (phase === "delivering") return shares ? "Abrindo…" : "Baixando…";
  if (mode === "image") return face === "front" ? "Salvar frente" : "Salvar verso";
  if (videoUrl) return shares ? "Salvar / Compartilhar" : "Baixar vídeo";
  return "Gerar vídeo";
}

export function ShareActions({ state, flow, ready, shares }: ShareActionsProps) {
  const { mode, face, videoMode, phase, progress, message, failed } = state;
  const recording = phase === "recording";
  const muted = mode === "video" && !flow.video;
  const detail = mode === "image" ? "PNG · 1080 × 1920" : `${(flow.video?.extension ?? "vídeo").toUpperCase()} · ${secondsOf(videoMode)} s · sem som`;
  return (
    <div className="share-panel">
      <div className="share-choices">
        <div className="share-modes" role="group" aria-label="Formato">
          {MODES.map(({ id, label }) => (
            <button key={id} type="button" className="share-mode" aria-pressed={mode === id} disabled={phase !== "rest"} onClick={() => flow.setMode(id)}>
              <span>{label}</span>
            </button>
          ))}
        </div>
        {mode === "image" && (
          <div className="share-modes share-sides" role="group" aria-label="Lado do cartão">
            {SIDES.map(({ id, label }) => (
              <button key={id} type="button" className="share-mode" aria-pressed={face === id} disabled={phase !== "rest"} onClick={() => flow.setFace(id)}>
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}
        {mode === "video" && !muted && (
          <div className="share-modes share-sides" role="group" aria-label="Versão do vídeo">
            {VERSIONS.map(({ id, label }) => (
              <button key={id} type="button" className="share-mode" aria-pressed={videoMode === id} disabled={phase === "rendering" || phase === "delivering"} onClick={() => flow.setVideoMode(id)}>
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {!muted && <p className="micro share-detail">{detail}</p>}
      {muted ? (
        <p className="share-note">Este navegador não grava vídeo. A imagem continua disponível.</p>
      ) : recording ? (
        <button type="button" className="text-button is-main" onClick={flow.interrupt}>
          <span>Cancelar</span>
        </button>
      ) : (
        <button type="button" className="text-button is-main" disabled={!ready || phase !== "rest"} onClick={() => void flow.act()}>
          <span>{actionOf(state, shares)}</span>
        </button>
      )}
      <div className="share-progress" data-active={recording || undefined} role={recording ? "progressbar" : undefined} aria-label={recording ? "Gerando vídeo" : undefined} aria-valuenow={recording ? Math.round(progress * 100) : undefined}>
        <span style={{ transform: `scaleX(${recording ? progress : 0})` }} />
      </div>
      <p className="share-note" role={failed ? "alert" : "status"}>
        {recording ? "Gerando vídeo" : message}
      </p>
    </div>
  );
}

export function ShareSheet({ aura, songs, hues, onClose }: ShareSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const leafRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLSpanElement>(null);
  const shownRef = useRef<CardFace>("front");
  const stageRef = useRef<CardStage | null>(null);
  const [renderer, setRenderer] = useState<CardRenderer | null>(null);
  const [broken, setBroken] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shares] = useState(sharesFiles);
  const [flow] = useState(() =>
    createShareFlow({
      name: fileNameOf(aura.symbols.number, aura.symbols.archetype),
      video: videoFormat(),
      renderImage: (face) => stageRef.current!.toPng(face),
      recordVideo: (options) => stageRef.current!.record(options),
    }),
  );
  const state = useSyncExternalStore(flow.subscribe, flow.getState, flow.getState);
  const { mode, face, videoMode, phase, videoUrl } = state;

  useLayoutEffect(() => {
    if (sheetRef.current) condense(sheetRef.current);
    sheetRef.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const leave = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", leave);
    return () => document.removeEventListener("keydown", leave);
  }, [onClose]);

  useEffect(() => () => flow.dispose(), [flow]);

  useEffect(() => {
    let current = true;
    let made: CardRenderer | null = null;
    prepareCard(aura, songs, hues).then(
      (card) => {
        if (!current) return card.dispose();
        made = card;
        setRenderer(card);
      },
      () => {
        if (current) setBroken(true);
      },
    );
    return () => {
      current = false;
      made?.dispose();
      setRenderer(null);
    };
  }, [aura, songs, hues, attempt]);

  useLayoutEffect(() => {
    if (!renderer || !canvasRef.current) return;
    const stage = createCardStage(canvasRef.current, renderer);
    stageRef.current = stage;
    return () => {
      stageRef.current = null;
      stage.dispose();
    };
  }, [renderer]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!renderer || !stage || phase === "recording" || videoUrl) return;
    if (mode === "video") stage.rehearse(videoMode, reducedMotion() || !flow.video);
    else stage.show(shownRef.current, reducedMotion());
  }, [renderer, mode, videoMode, phase, videoUrl, flow]);

  const land = useCallback((next: CardFace) => {
    shownRef.current = next;
    stageRef.current?.show(next, reducedMotion());
  }, []);

  useLayoutEffect(() => {
    if (shownRef.current === face) return;
    const leaf = leafRef.current;
    const sheen = sheenRef.current;
    if (!leaf || !sheen || reducedMotion()) return land(face);
    const turn = gsap.timeline();
    turn
      .set(leaf, { willChange: "transform" })
      .to(leaf, { rotationY: -4, duration: 0.12, ease: "sine.out" })
      .to(leaf, { rotationY: 90, duration: 0.34, ease: "sine.in" })
      .to(sheen, { opacity: 0.5, duration: 0.34, ease: "sine.in" }, "<")
      .call(() => land(face))
      .set(leaf, { rotationY: -90 })
      .set(sheen, { backgroundColor: "#fff", opacity: 0.14 })
      .to(leaf, { rotationY: 0, duration: 0.56, ease: "power2.out", clearProps: "transform,willChange" })
      .to(sheen, { opacity: 0, duration: 0.46, ease: "sine.out", clearProps: "opacity,backgroundColor" }, "<");
    return () => {
      turn.kill();
      gsap.set([leaf, sheen], { clearProps: "transform,willChange,opacity,backgroundColor" });
    };
  }, [face, land]);

  return (
    <div ref={sheetRef} className="share" role="dialog" aria-modal="true" aria-label="Compartilhar aura">
      <div className="top-bar">
        <button type="button" className="text-button" onClick={onClose}>
          <span>← Fechar</span>
        </button>
      </div>
      <div className="share-stage" aria-busy={!renderer && !broken}>
        {broken ? (
          <div className="failure" role="alert">
            <p>O cartão não carregou. Confira sua conexão.</p>
            <button
              type="button"
              className="text-button is-main"
              onClick={() => {
                setBroken(false);
                setAttempt(attempt + 1);
              }}
            >
              <span>Tentar novamente</span>
            </button>
          </div>
        ) : (
          <>
            <div ref={leafRef} className="share-card" data-scene={mode} hidden={videoUrl !== null || !renderer}>
              <canvas ref={canvasRef} role="img" aria-label={mode === "video" ? (videoMode === "front" ? "Prévia da frente do cartão em movimento" : "Prévia do cartão virando") : `${face === "front" ? "Frente" : "Verso"} do cartão ${aura.symbols.number}, ${aura.symbols.archetype}`} />
              <span ref={sheenRef} className="share-sheen" aria-hidden="true" />
              {mode === "image" && <button type="button" className="share-turn" disabled={phase !== "rest"} aria-label={face === "front" ? "Virar para o verso" : "Virar para a frente"} onClick={() => flow.setFace(otherSide(face))} />}
            </div>
            {videoUrl && <video className="share-card" data-scene="video" src={videoUrl} loop muted playsInline autoPlay={!reducedMotion()} controls={reducedMotion()} aria-label={videoMode === "front" ? "Vídeo da frente do cartão" : "Vídeo do cartão com verso"} />}
            {!renderer && <span className="waiting-thread" aria-hidden="true" />}
          </>
        )}
      </div>
      {!broken && <ShareActions state={state} flow={flow} ready={renderer !== null} shares={shares} />}
    </div>
  );
}
