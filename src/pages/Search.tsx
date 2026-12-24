import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import type { Song } from "../core/song";
import { abandons, homeStore, SLOT_NAMES, trayPath, useHome, type HomeMode, type HomeStore } from "../services/home";
import { createHomeMotion, type HomeMotion } from "../ui/homeMotion";
import { Star } from "../ui/Engraving";
import { IconClose, IconSearch } from "../ui/Icons";
import { ModeSwitch } from "../ui/ModeSwitch";
import { RitualTray } from "../ui/RitualTray";
import { SongList } from "../ui/SongList";

const LINES: Record<HomeMode, string> = {
  track: "a música, por dentro",
  synastry: "duas músicas, um encontro",
  ritual: "três músicas, uma só aura",
};

interface SearchProps {
  onPick: (songs: Song[], origin: Element) => void;
  store?: HomeStore;
}

const SUGGESTIONS = ["Tribalistas", "Milton Nascimento", "Radiohead", "Daft Punk", "Rosalía"];

export function Search({ onPick, store = homeStore }: SearchProps) {
  const { mode, active: searching, query, status, results, slots, notice } = useHome(store);
  const [arrival] = useState(() => (store.visit.entered ? "settled" : "enter"));
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  const ghostsRef = useRef<HTMLDivElement>(null);
  const motionRef = useRef<HomeMotion | null>(null);
  const heldRef = useRef(false);
  const gathering = mode !== "track";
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
    return () => {
      store.dismissNotice();
      if (store.getState().query.trim() === "") store.leave();
    };
  }, [store]);

  const pick = (song: Song, button: HTMLButtonElement) => {
    if (gathering) {
      store.add(song);
      return;
    }
    store.visit.opened = song.id;
    onPick([song], button);
  };

  const reveal = (button: HTMLElement) => {
    if (trayPath(slots)) onPick(slots.filter((song): song is Song => song !== null), button);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (query.trim()) inputRef.current?.blur();
  };

  const clear = () => {
    if (!query) {
      store.leave();
      return;
    }
    store.setQuery("");
    inputRef.current?.focus();
  };

  const suggest = (name: string) => {
    store.setQuery(name);
    inputRef.current?.focus({ preventScroll: true });
  };

  const escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !searching) return;
    event.preventDefault();
    if (query) store.setQuery("");
    else store.leave();
  };

  const drift = ({ relatedTarget }: FocusEvent) => {
    const held = heldRef.current || (relatedTarget instanceof Node && rootRef.current!.contains(relatedTarget));
    if (abandons(store.getState(), { held, focused: document.hasFocus() })) store.leave();
  };

  const announcement = status === "ready" ? `${results.length} ${results.length === 1 ? "música encontrada" : "músicas encontradas"}` : "";
  const label = !gathering || nextSlot < 0 ? "Busque uma música" : mode === "ritual" ? `Busque a música do ${SLOT_NAMES[nextSlot].toLowerCase()}` : `Busque a ${["primeira", "segunda"][nextSlot]} música`;

  return (
    <main
      ref={rootRef}
      className="home"
      data-view={searching ? "results" : "welcome"}
      data-mode={mode}
      data-arrival={arrival}
      onPointerDown={(event) => {
        heldRef.current = event.target instanceof Element && event.target.closest("button, a, input, .home-form") !== null;
      }}
      onPointerUp={() => {
        heldRef.current = false;
      }}
      onPointerCancel={() => {
        heldRef.current = false;
      }}
    >
      <div ref={ghostsRef} className="home-ghosts" aria-hidden="true" />

      <div className="home-top" data-block="">
        <header className="home-head">
          <h1 className="home-mark">
            <button type="button" className="home-return" disabled={!searching} aria-label={searching ? "aura, voltar ao início" : "aura"} onClick={store.leave}>
              <span data-move="mark">aura</span>
            </button>
          </h1>
          {!searching && (
            <span className="home-seal" data-part="seal" aria-hidden="true">
              <Star className="star" />
            </span>
          )}
          {!searching && (
            <p key={mode} className="home-line micro" data-part={`line:${mode}`}>
              {LINES[mode]}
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
            onKeyDown={escape}
            onBlur={drift}
          />
          {searching && (
            <button type="button" className="home-clear" aria-label={query ? "Limpar busca" : "Sair da busca"} onClick={clear}>
              <IconClose />
            </button>
          )}
        </form>
      </div>

      <div key={searching ? "results" : "welcome"} id="home-panel" role="tabpanel" aria-label={LINES[mode]} className="home-sheet" data-list={searching || undefined} data-block="" data-move={searching ? "sheet" : undefined} data-part={searching ? "sheet" : undefined}>
        <section
          ref={resultsRef}
          className="home-results"
          aria-label={results.length ? "Resultados" : "Sugestões"}
          aria-busy={status === "loading"}
          onScroll={(event) => {
            store.visit.scroll = event.currentTarget.scrollTop;
          }}
        >
          <p className="sr-only" role="status">
            {announcement}
          </p>
          {!query.trim() && (
            <ul className="suggestions" data-part="suggestions">
              {SUGGESTIONS.map((name) => (
                <li key={name} data-item="">
                  <button type="button" className="suggestion" onClick={() => suggest(name)}>
                    <span>{name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {searching && results.length > 0 && <SongList songs={results} slots={gathering ? slots : undefined} onPick={pick} />}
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
        {gathering && <RitualTray key={mode} kind={mode} slots={slots} notice={notice} onRemove={store.remove} onReveal={reveal} />}
        <footer className="home-foot">
          <Link to="/privacidade">
            <span>Privacidade</span>
          </Link>
        </footer>
      </div>
    </main>
  );
}
