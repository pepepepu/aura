import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { gsap } from "gsap";
import type { Song } from "../core/song";
import { loadPalette, searchSongs } from "../services/music";
import { HOME, fontsReady, irisTo, reducedMotion } from "../ui/atmosphere";
import { AmbientField } from "../ui/AmbientField";
import { SplitText } from "../ui/SplitText";
import { IconSearch } from "../ui/Icons";
import { Discos, Indice, Poema, type ResultStyle } from "../ui/Results";

const STYLES: Record<ResultStyle, typeof Indice> = { indice: Indice, discos: Discos, poema: Poema };

/** Estilo da lista: ?lista=indice|discos|poema (fica lembrado neste navegador). */
function readStyle(): ResultStyle {
  const fromUrl = new URLSearchParams(window.location.search).get("lista");
  if (fromUrl && fromUrl in STYLES) {
    try {
      localStorage.setItem("aura:lista", fromUrl);
    } catch {
      /* navegação privada */
    }
    return fromUrl as ResultStyle;
  }
  try {
    const saved = localStorage.getItem("aura:lista");
    if (saved && saved in STYLES) return saved as ResultStyle;
  } catch {
    /* navegação privada */
  }
  return "indice";
}

export interface Origin {
  x: number;
  y: number;
  size: number;
}

const SUGGESTIONS = ["Tribalistas", "Milton Nascimento", "Radiohead", "Daft Punk", "Rosalía"];

type Status = "idle" | "loading" | "ready" | "empty" | "error";

export function Search({ onPick }: { onPick: (song: Song, origin: Origin) => void }) {
  const root = useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Song[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [style] = useState<ResultStyle>(readStyle);
  const busy = useRef(false);

  // Volta ao clima da busca e faz a abertura.
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.set(".search-head, .search-form, .search-results, .search-foot", { autoAlpha: 0 });
    }, root);
    let alive = true;
    Promise.all([irisTo(HOME), fontsReady()]).then(() => {
      if (!alive) return;
      ctx.add(() => {
        const fast = reducedMotion();
        const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
        tl.set(".search-head, .search-form, .search-results, .search-foot", { autoAlpha: 1 })
          .fromTo(".wordmark", { letterSpacing: "0.12em" }, { letterSpacing: "-0.03em", duration: fast ? 0.01 : 2.6, ease: "power3.out" })
          .from(
            ".wordmark .ch",
            {
              opacity: 0,
              scale: 0.86,
              yPercent: 10,
              filter: "blur(18px)",
              duration: fast ? 0.01 : 2.2,
              ease: "power3.out",
              stagger: { each: 0.14, from: "start" },
            },
            0,
          )
          .from(".tagline .ch", { opacity: 0, y: 8, filter: "blur(6px)", duration: 1, stagger: 0.018 }, "-=1.1")
          .from(".search-form", { clipPath: "inset(0 100% 0 0)", duration: 1.2, ease: "expo.inOut" }, "-=1.0")
          .from(".search-form svg", { rotate: -120, scale: 0, duration: 1 }, "-=0.6")
          .from(".chip", { y: 16, opacity: 0, filter: "blur(6px)", duration: 0.9, stagger: 0.07 }, "-=0.7")
          .from(".search-foot", { opacity: 0, duration: 1 }, "-=0.6");
      });
    });
    return () => {
      alive = false;
      ctx.revert();
    };
  }, []);

  // Busca enquanto a pessoa digita.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setStatus("idle");
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setStatus("loading");
      try {
        const songs = await searchSongs(q, controller.signal);
        setResults(songs);
        setStatus(songs.length ? "ready" : "empty");
      } catch (error) {
        if ((error as Error).name !== "AbortError") setStatus("error");
      }
    }, 320);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const List = STYLES[style];

  const pick = (song: Song, button: HTMLButtonElement) => {
    if (busy.current) return;
    busy.current = true;
    loadPalette(song); // começa a ler as cores durante a saída
    const thumb = button.querySelector(".thumb")!.getBoundingClientRect();
    const origin = { x: thumb.left + thumb.width / 2, y: thumb.top + thumb.height / 2, size: thumb.width };
    const others = gsap.utils.toArray<HTMLElement>(".result", root.current).filter((el) => el !== button);
    gsap
      .timeline({ defaults: { ease: "expo.in" }, onComplete: () => onPick(song, origin) })
      .to(button.querySelectorAll(":scope > *:not(.thumb):not(.disc), .disc-label"), { opacity: 0, filter: "blur(8px)", duration: 0.5, ease: "power2.in" }, 0)
      .to(button.parentElement?.querySelectorAll(".rule") ?? [], { scaleX: 0, duration: 0.6 }, 0)
      .to(others, { opacity: 0, scale: 0.96, filter: "blur(12px)", duration: 0.6, ease: "power2.in", stagger: 0.04 }, 0)
      .to(".rule, .sep", { opacity: 0, duration: 0.5 }, 0)
      .to(".wordmark .ch", { yPercent: -8, scale: 1.04, opacity: 0, filter: "blur(14px)", duration: 0.7, ease: "power2.in", stagger: { each: 0.05, from: "end" } }, 0.05)
      .to(".tagline, .search-form, .search-foot, .pager", { opacity: 0, filter: "blur(8px)", duration: 0.6, ease: "power2.in" }, 0.1);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <main ref={root} className="screen search">
      <AmbientField />
      <header className="search-head">
        <SplitText as="h1" className="wordmark" text="aura" />
        <SplitText as="p" className="tagline" text="o DNA de uma música" />
      </header>

      <form className="search-form field" role="search" onSubmit={submit}>
        <IconSearch />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Busque uma música"
          aria-label="Busque uma música"
          autoComplete="off"
          enterKeyHint="search"
        />
      </form>

      <div className="search-results">
        {status === "idle" && (
          <div className="chips">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" className="pill chip" onClick={() => setQuery(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {status === "loading" && !results.length && <p className="note">procurando…</p>}
        {status === "empty" && <p className="note">nada encontrado</p>}
        {status === "error" && <p className="note">a busca falhou, tente de novo</p>}
        {results.length > 0 && <List songs={results} onPick={pick} />}
      </div>

      <footer className="search-foot">
        <Link className="link" to="/privacidade">
          privacidade
        </Link>
      </footer>
    </main>
  );
}
