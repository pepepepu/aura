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

interface PathCopy {
  missing: string;
  hint: string;
  subject: string;
  waiting: string;
  title: string | null;
}

const COPY: Record<string, PathCopy> = {
  musica: {
    missing: "Essa música não existe",
    hint: "O endereço pode estar incompleto, ou a música saiu do catálogo.",
    subject: "a música",
    waiting: "Ouvindo por dentro",
    title: null,
  },
  sinastria: {
    missing: "Esse encontro não existe",
    hint: "O endereço precisa de duas músicas diferentes que estejam no catálogo.",
    subject: "as músicas",
    waiting: "Ouvindo as duas",
    title: "Sinastria",
  },
  ritual: {
    missing: "Esse ritual não existe",
    hint: "O endereço precisa de três músicas diferentes que estejam no catálogo.",
    subject: "as músicas",
    waiting: "Ouvindo as três",
    title: "Ritual de 3",
  },
};

function Failure({ state, copy, onRetry }: { state: AuraState; copy: PathCopy; onRetry: () => void }) {
  const navigate = useNavigate();
  const offline = state.status === "offline";
  return (
    <div className="failure" role="alert">
      <h1 className="failure-title">{offline ? "A conexão falhou" : copy.missing}</h1>
      <p>{offline ? `Não foi possível buscar ${copy.subject} agora. O link continua valendo.` : copy.hint}</p>
      <button type="button" className="text-button is-main" onClick={offline ? onRetry : () => navigate("/")}>
        <span>{offline ? "Tentar novamente" : "Voltar à busca"}</span>
      </button>
    </div>
  );
}

function Waiting({ label }: { label: string }) {
  return (
    <>
      <h1 className="waiting-title">{label}</h1>
      <span className="waiting-thread" aria-hidden="true" />
    </>
  );
}

function Revealed({ aura, playing }: { aura: Aura; playing: boolean }) {
  const plate = useMemo(() => plateOf(aura), [aura]);
  const { number, archetype, reading } = aura.symbols;
  return (
    <article className="omen" data-kind={aura.kind} data-digits={number.length}>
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
  const copy = COPY[pathname.split("/")[1]] ?? COPY.musica;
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
    if (songs.length) document.title = `${copy.title ?? songs[0].title} · aura`;
    return () => {
      document.title = previous;
    };
  }, [songs, copy]);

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
            <Failure state={state} copy={copy} onRetry={session.retry} />
          ) : open && aura ? (
            <Revealed aura={aura} playing={playing} />
          ) : (
            <div ref={waitingRef} className="waiting">
              <Waiting label={songs.length ? copy.waiting : "Procurando"} />
            </div>
          )}
        </div>
        {songs.length > 0 && <TrackList songs={songs} tracks={aura?.tracks ?? null} listening={listening} onListen={listen} />}
      </main>
      {sharing && aura && <ShareSheet aura={aura} songs={songs} onClose={closeShare} />}
    </>
  );
}
