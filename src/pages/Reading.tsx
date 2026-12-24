import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import type { Aura } from "../core/aura";
import { plateOf } from "../core/plate";
import type { Song } from "../core/song";
import { auraSession, readTarget, useAura, type AuraSession, type AuraState } from "../services/aura";
import { preview, type PreviewPlayer } from "../services/preview";
import { CopyLink } from "../ui/CopyLink";
import { Engraving, Star } from "../ui/Engraving";
import { dissolve, unfold } from "../ui/passage";
import { ShareSheet } from "../ui/ShareSheet";
import { TopBar } from "../ui/TopBar";
import { TrackList } from "../ui/TrackList";
import { useListening } from "../ui/useListening";

interface ReadingProps {
  session?: AuraSession;
  player?: PreviewPlayer;
}

const WAITING_EXIT_SECONDS = 0.28;

function Failure({ state, ritual, onRetry }: { state: AuraState; ritual: boolean; onRetry: () => void }) {
  const navigate = useNavigate();
  const offline = state.status === "offline";
  const title = offline ? "A conexão falhou" : ritual ? "Esse ritual não existe" : "Essa música não existe";
  const text = offline
    ? `Não foi possível buscar ${ritual ? "as músicas" : "a música"} agora. O link continua valendo.`
    : ritual
      ? "O endereço precisa de três músicas diferentes que estejam no catálogo."
      : "O endereço pode estar incompleto, ou a música saiu do catálogo.";
  return (
    <div className="failure" role="alert">
      <h1 className="failure-title">{title}</h1>
      <p>{text}</p>
      <button type="button" className="text-button is-main" onClick={offline ? onRetry : () => navigate("/")}>
        <span>{offline ? "Tentar novamente" : "Voltar à busca"}</span>
      </button>
    </div>
  );
}

function Waiting({ found, ritual }: { found: boolean; ritual: boolean }) {
  return (
    <>
      <h1 className="waiting-title">{found ? (ritual ? "Ouvindo as três" : "Ouvindo por dentro") : "Procurando"}</h1>
      <span className="waiting-thread" aria-hidden="true" />
    </>
  );
}

function Revealed({ aura, playing }: { aura: Aura; playing: boolean }) {
  const plate = useMemo(() => plateOf(aura), [aura]);
  const { number, archetype, reading } = aura.symbols;
  return (
    <article className="omen" data-digits={number.length}>
      <p className="omen-head micro" data-emerge="">
        <span>{plate.heading}</span>
        <span className="omen-rule" aria-hidden="true" />
        <span>{plate.field}</span>
      </p>
      <div className="omen-figure">
        <Engraving plate={plate} playing={playing} />
        <p className="omen-number" data-emerge="first">
          {number}
        </p>
        <p className="omen-margin micro" data-emerge="trace" aria-hidden="true">
          <span>Lâmina</span>
          <span>{plate.numeral}</span>
        </p>
      </div>
      <span className="omen-seal" data-emerge="" aria-hidden="true">
        <Star className="star" />
      </span>
      <h1 className="omen-title" data-emerge="">
        {archetype}
      </h1>
      <p className="omen-text" data-emerge="">
        {(reading.match(/[^.]+\./g) ?? [reading]).map((sentence) => (
          <span key={sentence}>{sentence.trim()} </span>
        ))}
      </p>
    </article>
  );
}

export function Reading({ session = auraSession, player = preview }: ReadingProps) {
  const { pathname } = useLocation();
  const target = readTarget(pathname);
  const live = useAura(session);
  const [kept, setKept] = useState<AuraState | null>(live.key === target?.key ? live : null);
  if (live.key === target?.key && live !== kept) setKept(live);
  const state = kept ?? { key: null, status: "loading" as const, songs: [], aura: null, field: null };
  const { status, songs, aura } = state;
  const ritual = pathname.startsWith("/ritual");
  const listening = useListening(player);
  const [open, setOpen] = useState(status === "ready");
  const mainRef = useRef<HTMLElement>(null);
  const shareRef = useRef<HTMLButtonElement>(null);
  const [sharing, setSharing] = useState(false);
  const waitingRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (status !== "ready" || open) return;
    return waitingRef.current ? dissolve(waitingRef.current, () => setOpen(true), WAITING_EXIT_SECONDS) : setOpen(true);
  }, [status, open]);

  useLayoutEffect(() => (open && mainRef.current ? unfold(mainRef.current) : undefined), [open]);

  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const previous = document.title;
    if (songs.length) document.title = `${ritual ? "Ritual de 3" : songs[0].title} · aura`;
    return () => {
      document.title = previous;
    };
  }, [songs, ritual]);

  const closeShare = useCallback(() => {
    flushSync(() => setSharing(false));
    shareRef.current?.focus({ preventScroll: true });
  }, []);

  const failed = status === "offline" || status === "missing" || status === "invalid";
  const playing = listening.state === "playing" && songs.some((song) => song.previewUrl !== null && song.previewUrl === listening.url);
  const listen = (song: Song) => {
    if (song.previewUrl) player.toggle(song.previewUrl);
    else player.stop(0.4);
  };

  return (
    <>
      <main ref={mainRef} className="reading" tabIndex={-1} inert={sharing} data-hushed={sharing || undefined} aria-busy={status === "loading" || status === "listening"}>
        <TopBar>
          {songs.length > 0 && (
            <>
              <CopyLink ids={songs.map((song) => song.id)} />
              {aura && (
                <button ref={shareRef} type="button" className="text-button" aria-haspopup="dialog" onClick={() => setSharing(true)}>
                  <span>Compartilhar</span>
                </button>
              )}
            </>
          )}
        </TopBar>
        <p className="sr-only" role="status">
          {open && aura ? `Aura revelada: ${aura.symbols.archetype}` : songs.length ? "Lendo a aura" : ""}
        </p>
        <div className="stage">
          {failed ? (
            <Failure state={state} ritual={ritual} onRetry={session.retry} />
          ) : open && aura ? (
            <Revealed aura={aura} playing={playing} />
          ) : (
            <div ref={waitingRef} className="waiting">
              <Waiting found={songs.length > 0} ritual={ritual} />
            </div>
          )}
        </div>
        {songs.length > 0 && <TrackList songs={songs} tracks={aura?.tracks ?? null} listening={listening} onListen={listen} />}
      </main>
      {sharing && aura && <ShareSheet aura={aura} songs={songs} onClose={closeShare} />}
    </>
  );
}
