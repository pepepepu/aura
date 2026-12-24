import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Aura } from "../core/aura";
import type { CardRenderer } from "../core/cardRender";
import type { Song } from "../core/song";
import { createCardStage, prepareCard, type CardStage } from "../services/card";
import { createShareFlow, fileNameOf, sharesFiles, videoFormat, type ShareFlow, type ShareMode, type ShareState } from "../services/share";
import { reducedMotion } from "./atmosphere";
import { condense } from "./passage";

interface ShareSheetProps {
  aura: Aura;
  songs: readonly Song[];
  onClose: () => void;
}

interface ShareActionsProps {
  state: ShareState;
  flow: Pick<ShareFlow, "video" | "setMode" | "act" | "cancel">;
  ready: boolean;
  shares: boolean;
}

const MODES: { id: ShareMode; label: string }[] = [
  { id: "image", label: "Imagem" },
  { id: "video", label: "Vídeo" },
];

function actionOf({ mode, phase, videoUrl }: ShareState, shares: boolean): string {
  if (phase === "rendering") return "Gerando…";
  if (phase === "delivering") return shares ? "Abrindo…" : "Baixando…";
  if (mode === "image") return shares ? "Compartilhar imagem" : "Baixar imagem";
  if (videoUrl) return shares ? "Salvar / Compartilhar" : "Baixar vídeo";
  return "Gerar vídeo";
}

export function ShareActions({ state, flow, ready, shares }: ShareActionsProps) {
  const { mode, phase, progress, message, failed } = state;
  const recording = phase === "recording";
  const muted = mode === "video" && !flow.video;
  const detail = mode === "image" ? "PNG · 1080 × 1920" : `${(flow.video?.extension ?? "vídeo").toUpperCase()} · 6 s · sem som`;
  return (
    <div className="share-panel">
      <div className="share-modes" role="group" aria-label="Formato">
        {MODES.map(({ id, label }) => (
          <button key={id} type="button" className="share-mode" aria-pressed={mode === id} disabled={phase !== "rest"} onClick={() => flow.setMode(id)}>
            <span>{label}</span>
          </button>
        ))}
      </div>
      {!muted && <p className="micro share-detail">{detail}</p>}
      {muted ? (
        <p className="share-note">Este navegador não grava vídeo. A imagem continua disponível.</p>
      ) : recording ? (
        <button type="button" className="text-button is-main" onClick={flow.cancel}>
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

export function ShareSheet({ aura, songs, onClose }: ShareSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<CardStage | null>(null);
  const [renderer, setRenderer] = useState<CardRenderer | null>(null);
  const [broken, setBroken] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shares] = useState(sharesFiles);
  const [flow] = useState(() =>
    createShareFlow({
      name: fileNameOf(aura.symbols.number, aura.symbols.archetype),
      video: videoFormat(),
      renderImage: () => stageRef.current!.toPng(),
      recordVideo: (options) => stageRef.current!.record(options),
    }),
  );
  const state = useSyncExternalStore(flow.subscribe, flow.getState, flow.getState);
  const { mode, phase, videoUrl } = state;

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
    prepareCard(aura, songs).then(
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
  }, [aura, songs, attempt]);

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
    if (!renderer || !stage || phase !== "rest" || videoUrl) return;
    if (mode === "video" && flow.video && !reducedMotion()) stage.animate();
    else stage.still();
  }, [renderer, mode, phase, videoUrl, flow]);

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
            <p>O card não carregou. Confira sua conexão.</p>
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
            <canvas ref={canvasRef} className="share-card" hidden={videoUrl !== null || !renderer} role="img" aria-label={`Card da aura ${aura.symbols.number}, ${aura.symbols.archetype}`} />
            {videoUrl && <video className="share-card" src={videoUrl} loop muted playsInline autoPlay={!reducedMotion()} controls={reducedMotion()} aria-label="Vídeo do card" />}
            {!renderer && <span className="waiting-thread" aria-hidden="true" />}
          </>
        )}
      </div>
      {!broken && <ShareActions state={state} flow={flow} ready={renderer !== null} shares={shares} />}
    </div>
  );
}
