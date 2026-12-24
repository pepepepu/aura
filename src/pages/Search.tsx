import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { Song } from "../core/song";
import { homeStore, isSearching, ritualPath, SLOT_NAMES, useHome, type HomeStore } from "../services/home";
import { loadPalette } from "../services/music";
import { preview } from "../services/preview";
import { reducedMotion, settleAtmosphere, tintAtmosphere } from "../ui/atmosphere";
import { AuraField, type AuraPulse } from "../ui/AuraField";
import { filmTexture } from "../ui/film";
import { createHomeMotion, type HomeMotion } from "../ui/homeMotion";
import { IconClose, IconSearch } from "../ui/Icons";
import { ModeSwitch } from "../ui/ModeSwitch";
import { RitualTray } from "../ui/RitualTray";
import { SongList } from "../ui/SongList";

export interface Origin {
  x: number;
  y: number;
  size: number;
}

interface SearchProps {
  onPick: (song: Song, origin: Origin) => void;
  onReveal: (path: string) => void;
  store?: HomeStore;
}

const SUGGESTIONS = ["Tribalistas", "Milton Nascimento", "Radiohead", "Daft Punk", "Rosalía"];
const FLIGHT_LIMIT_MS = 8000;

function launchCover(button: HTMLButtonElement): Origin {
  const cover = button.querySelector<HTMLElement>(".song-cover") ?? button;
  const { left, top, width, height } = cover.getBoundingClientRect();
  if (cover instanceof HTMLImageElement && !reducedMotion()) {
    const flying = cover.cloneNode() as HTMLImageElement;
    flying.className = "flying-cover";
    Object.assign(flying.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    document.body.appendChild(flying);
    setTimeout(() => flying.remove(), FLIGHT_LIMIT_MS);
  }
  return { x: left + width / 2, y: top + height / 2, size: width };
}

export function Search({ onPick, onReveal, store = homeStore }: SearchProps) {
  const { mode, query, status, results, slots, notice, field } = useHome(store);
  const [arrival] = useState(() => (store.visit.entered ? "return" : "enter"));
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  const ghostsRef = useRef<HTMLDivElement>(null);
  const filmRef = useRef<HTMLDivElement>(null);
  const motionRef = useRef<HomeMotion | null>(null);
  const [pulse, setPulse] = useState<AuraPulse | null>(null);
  const searching = isSearching({ query });
  const ritual = mode === "ritual";
  const nextSlot = slots.indexOf(null);

  useLayoutEffect(() => {
    const motion = createHomeMotion(rootRef.current!, ghostsRef.current!);
    motionRef.current = motion;
    const release = store.subscribe(motion.remember);
    return () => {
      release();
      motion.dispose();
      motionRef.current = null;
    };
  }, [store]);

  useLayoutEffect(() => {
    const arriving = store.getState().field;
    settleAtmosphere({ background: arriving.surface, ink: arriving.ink });
    tintAtmosphere(arriving, true);
    if (filmRef.current) filmRef.current.style.backgroundImage = filmTexture();
    if (store.visit.opened) resultsRef.current?.querySelector<HTMLElement>(`[data-song="${store.visit.opened}"]`)?.focus({ preventScroll: true });
    store.visit.opened = null;
  }, [store]);

  useLayoutEffect(() => {
    if (resultsRef.current) resultsRef.current.scrollTop = store.visit.scroll;
  }, [store, searching, results]);

  useLayoutEffect(() => {
    motionRef.current?.play();
  }, [mode, searching, status, results, slots, notice]);

  useEffect(() => {
    store.visit.entered = true;
    return store.dismissNotice;
  }, [store]);

  const depart = (target: Element, go: () => void) => {
    const { left, top, width, height } = target.getBoundingClientRect();
    setPulse({ x: (left + width / 2) / window.innerWidth, y: (top + height / 2) / window.innerHeight });
    if (motionRef.current) motionRef.current.leave(go);
    else go();
  };

  const pick = (song: Song, button: HTMLButtonElement) => {
    if (ritual) {
      store.add(song);
      return;
    }
    preview.unlock();
    void loadPalette(song);
    store.visit.opened = song.id;
    const origin = launchCover(button);
    depart(button, () => onPick(song, origin));
  };

  const reveal = (button: HTMLElement) => {
    const path = ritualPath(slots);
    if (!path) return;
    preview.unlock();
    depart(button, () => onReveal(path));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    inputRef.current?.blur();
  };

  const clear = () => {
    store.setQuery("");
    inputRef.current?.focus();
  };

  const announcement = status === "ready" ? `${results.length} ${results.length === 1 ? "música encontrada" : "músicas encontradas"}` : "";
  const label = ritual && nextSlot >= 0 ? `Busque a música do ${SLOT_NAMES[nextSlot].toLowerCase()}` : "Busque uma música";

  return (
    <main ref={rootRef} className="home" data-view={searching ? "results" : "welcome"} data-mode={mode} data-arrival={arrival}>
      <div className="home-field">
        <AuraField field={field} pulse={pulse} onTint={tintAtmosphere} />
      </div>
      <div ref={ghostsRef} className="home-ghosts" aria-hidden="true" />

      <div className="home-top" data-block="">
        <header className="home-head">
          <h1 className="home-mark">
            <span data-move="mark">aura</span>
          </h1>
          {!searching && (
            <p key={mode} className="home-line" data-part={`line:${mode}`}>
              {ritual ? "três músicas, uma só aura" : "a música, por dentro"}
            </p>
          )}
        </header>
        <ModeSwitch mode={mode} onChange={store.setMode} />
        <form className="home-form" role="search" data-busy={status === "loading" || undefined} data-move="form" onSubmit={submit}>
          <IconSearch />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => store.setQuery(event.target.value)}
            placeholder={label}
            aria-label={label}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
          />
          {query && (
            <button type="button" className="home-clear" aria-label="Limpar busca" onClick={clear}>
              <IconClose />
            </button>
          )}
        </form>
      </div>

      <div key={searching ? "results" : "welcome"} className="home-sheet" data-list={searching || undefined} data-block="" data-move={searching ? "sheet" : undefined} data-part={searching ? "sheet" : undefined}>
        <section
          ref={resultsRef}
          className="home-results"
          aria-label={searching ? "Resultados" : "Sugestões"}
          aria-busy={status === "loading"}
          onScroll={(event) => {
            store.visit.scroll = event.currentTarget.scrollTop;
          }}
        >
          <p className="sr-only" role="status">
            {announcement}
          </p>
          {!searching && (
            <ul className="suggestions" data-part="suggestions">
              {SUGGESTIONS.map((name) => (
                <li key={name} data-item="">
                  <button type="button" className="suggestion" onClick={() => store.setQuery(name)}>
                    <span>{name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {searching && results.length > 0 && <SongList songs={results} slots={ritual ? slots : undefined} onPick={pick} />}
          {searching && status === "loading" && !results.length && <p className="home-note" data-part="note:loading">Procurando…</p>}
          {searching && status === "empty" && (
            <p className="home-note" role="status" data-part="note:empty">
              Nada encontrado para “{query.trim()}”. Tente o nome do artista ou outra grafia.
            </p>
          )}
          {searching && status === "error" && (
            <div className="home-note" role="alert" data-part="note:error">
              <p>A busca não respondeu. Confira sua conexão.</p>
              <button type="button" className="suggestion is-alone" onClick={store.retry}>
                <span>Tentar de novo</span>
              </button>
            </div>
          )}
        </section>
      </div>

      <div className="home-bottom" data-block="">
        {ritual && <RitualTray slots={slots} notice={notice} onRemove={store.remove} onReveal={reveal} />}
        <footer className="home-foot">
          <Link to="/privacidade">
            <span>Privacidade</span>
          </Link>
        </footer>
      </div>
      <div ref={filmRef} className="home-film" aria-hidden="true" />
    </main>
  );
}
