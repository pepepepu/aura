import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { HOME_COLORS } from "../core/homeColors";
import { HOME_SCRIM } from "../core/home";
import type { Song } from "../core/song";
import { homeStore, isSearching, ritualPath, SLOT_NAMES, useHome, type HomeStore } from "../services/home";
import { loadPalette } from "../services/music";
import { preview } from "../services/preview";
import { HOME, reducedMotion, settleAtmosphere } from "../ui/atmosphere";
import { AuraField } from "../ui/AuraField";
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
const STYLE = { "--muted": HOME_COLORS.mutedInk, "--veil": HOME_SCRIM } as CSSProperties;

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
  const searching = isSearching({ query });
  const ritual = mode === "ritual";
  const nextSlot = slots.indexOf(null);

  useLayoutEffect(() => {
    settleAtmosphere(HOME);
    if (store.visit.opened) resultsRef.current?.querySelector<HTMLElement>(`[data-song="${store.visit.opened}"]`)?.focus({ preventScroll: true });
    store.visit.opened = null;
  }, [store]);

  useLayoutEffect(() => {
    if (resultsRef.current) resultsRef.current.scrollTop = store.visit.scroll;
  }, [store, searching, results]);

  useEffect(() => {
    store.visit.entered = true;
    return store.dismissNotice;
  }, [store]);

  const pick = (song: Song, button: HTMLButtonElement) => {
    if (ritual) {
      store.add(song);
      return;
    }
    preview.unlock();
    void loadPalette(song);
    store.visit.opened = song.id;
    onPick(song, launchCover(button));
  };

  const reveal = () => {
    const path = ritualPath(slots);
    if (!path) return;
    preview.unlock();
    onReveal(path);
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
    <main className="home" data-view={searching ? "results" : "welcome"} data-mode={mode} data-arrival={arrival} style={STYLE}>
      <div className="home-field">
        <AuraField field={field} />
      </div>
      <div className="home-veil" aria-hidden="true" />

      <div className="home-top">
        <header className="home-head">
          <h1 className="home-mark">aura</h1>
          <p className="home-line">{ritual ? "três músicas, uma só aura" : "a música, por dentro"}</p>
        </header>
        <ModeSwitch mode={mode} onChange={store.setMode} />
        <form className="home-form" role="search" onSubmit={submit}>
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
          {status === "loading" && <span className="home-loading" aria-hidden="true" />}
          {query && (
            <button type="button" className="home-clear" aria-label="Limpar busca" onClick={clear}>
              <IconClose />
            </button>
          )}
        </form>
      </div>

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
          <ul className="suggestions">
            {SUGGESTIONS.map((name) => (
              <li key={name}>
                <button type="button" className="suggestion" onClick={() => store.setQuery(name)}>
                  {name}
                </button>
              </li>
            ))}
          </ul>
        )}
        {searching && results.length > 0 && <SongList songs={results} slots={ritual ? slots : undefined} onPick={pick} />}
        {searching && status === "loading" && !results.length && <p className="home-note">Procurando…</p>}
        {searching && status === "empty" && (
          <p className="home-note" role="status">
            Nada encontrado para “{query.trim()}”. Tente o nome do artista ou outra grafia.
          </p>
        )}
        {searching && status === "error" && (
          <div className="home-note" role="alert">
            <p>A busca não respondeu. Confira sua conexão.</p>
            <button type="button" className="suggestion" onClick={store.retry}>
              Tentar de novo
            </button>
          </div>
        )}
      </section>

      <div className="home-bottom">
        {ritual && <RitualTray slots={slots} notice={notice} onRemove={store.remove} onReveal={reveal} />}
        <footer className="home-foot">
          <Link to="/privacidade">Privacidade</Link>
        </footer>
      </div>
    </main>
  );
}
