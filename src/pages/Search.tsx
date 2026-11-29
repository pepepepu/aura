import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { gsap } from "gsap";
import type { Song } from "../core/song";
import { coverAt, loadPalette, searchSongs } from "../services/music";
import { HOME, irisTo, reducedMotion } from "../ui/atmosphere";
import { AmbientField } from "../ui/AmbientField";
import { SplitText } from "../ui/SplitText";
import { IconSearch } from "../ui/Icons";

export interface Origin {
  x: number;
  y: number;
  size: number;
}

const SUGGESTIONS = ["Tribalistas", "Milton Nascimento", "Radiohead", "Daft Punk", "Rosalía"];

type Status = "idle" | "loading" | "ready" | "empty" | "error";

export function Search({ onPick }: { onPick: (song: Song, origin: Origin) => void }) {
  const root = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Song[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [page, setPage] = useState(0);
  const [fit, setFit] = useState({ rows: 5, row: 56 });
  const busy = useRef(false);

  // Volta ao clima da busca e faz a abertura.
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.set(".search-head, .search-form, .search-results, .search-foot", { autoAlpha: 0 });
    }, root);
    let alive = true;
    irisTo(HOME).then(() => {
      if (!alive) return;
      ctx.add(() => {
        const fast = reducedMotion();
        const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
        tl.set(".search-head, .search-form, .search-results, .search-foot", { autoAlpha: 1 })
          .from(".wordmark .ch", {
            yPercent: 115,
            rotate: () => gsap.utils.random(-14, 14),
            opacity: 0,
            filter: "blur(14px)",
            duration: fast ? 0.01 : 1.6,
            stagger: { each: 0.08, from: "random" },
          })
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

  // Quantas linhas cabem no espaço que sobrou: nada de rolagem.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const h = el.clientHeight;
      const gap = 10;
      const row = Math.max(46, Math.min(64, h / 5.5));
      setFit({ rows: Math.max(1, Math.floor((h + gap) / (row + gap))), row });
    });
    observer.observe(el);
    return () => observer.disconnect();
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
        setPage(0);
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

  const hasMore = results.length > fit.rows;
  const perPage = hasMore ? Math.max(1, fit.rows - 1) : fit.rows;
  const pages = Math.max(1, Math.ceil(results.length / perPage));
  const visible = results.slice(page * perPage, page * perPage + perPage);

  // Entrada das linhas a cada nova página de resultados.
  useLayoutEffect(() => {
    if (!visible.length) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".result",
        { y: 22, opacity: 0, filter: "blur(8px)" },
        { y: 0, opacity: 1, filter: "blur(0px)", duration: 0.9, ease: "expo.out", stagger: 0.06, clearProps: "filter" },
      );
      gsap.fromTo(".result .thumb", { scale: 0.4, rotate: -90 }, { scale: 1, rotate: 0, duration: 1.1, ease: "back.out(1.6)", stagger: 0.06 });
    }, listRef);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, page, perPage]);

  const pick = (song: Song, button: HTMLButtonElement) => {
    if (busy.current) return;
    busy.current = true;
    loadPalette(song); // começa a ler as cores durante a saída
    const thumb = button.querySelector(".thumb")!.getBoundingClientRect();
    const origin = { x: thumb.left + thumb.width / 2, y: thumb.top + thumb.height / 2, size: thumb.width };
    const others = gsap.utils.toArray<HTMLElement>(".result", root.current).filter((el) => el !== button);
    gsap
      .timeline({ defaults: { ease: "expo.in" }, onComplete: () => onPick(song, origin) })
      .to(button.querySelector(".result-text"), { opacity: 0, x: 12, duration: 0.45 }, 0)
      .to(button, { borderColor: "rgba(0,0,0,0)", duration: 0.45 }, 0)
      .to(others, { opacity: 0, x: (i) => (i % 2 ? 50 : -50), filter: "blur(10px)", duration: 0.55, stagger: 0.04 }, 0)
      .to(".wordmark .ch", { yPercent: -120, opacity: 0, filter: "blur(10px)", duration: 0.6, stagger: { each: 0.03, from: "random" } }, 0.05)
      .to(".tagline, .search-form, .search-foot, .pager", { opacity: 0, y: -14, duration: 0.5 }, 0.1);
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

      <div ref={listRef} className="search-results" style={{ ["--row" as string]: `${fit.row}px` }}>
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
        {visible.map((song) => (
          <button key={song.id} type="button" className="result pill" onClick={(e) => pick(song, e.currentTarget)}>
            <img className="thumb" src={coverAt(song.cover, 100)} alt="" draggable={false} />
            <span className="result-text">
              <span className="result-title">{song.title}</span>
              <span className="result-artist">{song.artist}</span>
            </span>
          </button>
        ))}
        {hasMore && (
          <button type="button" className="link pager" onClick={() => setPage((p) => (p + 1) % pages)}>
            {page + 1 < pages ? "mais" : "voltar ao início"}
          </button>
        )}
      </div>

      <footer className="search-foot">
        <Link className="link" to="/privacidade">
          privacidade
        </Link>
      </footer>
    </main>
  );
}
