import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import type { Song } from "../core/song";
import { coverAt } from "../services/music";

export type ResultStyle = "indice" | "discos" | "poema";

interface Props {
  songs: Song[];
  onPick: (song: Song, button: HTMLButtonElement) => void;
}

/** Tamanho do espaço disponível, para cada estilo decidir quanto cabe sem rolagem. */
function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

function Pager({ page, pages, onNext }: { page: number; pages: number; onNext: () => void }) {
  if (pages <= 1) return null;
  return (
    <button type="button" className="link pager" onClick={onNext}>
      {page + 1 < pages ? "mais" : "do início"}
    </button>
  );
}

function paginate<T>(items: T[], perPage: number, page: number) {
  const per = Math.max(1, perPage);
  const pages = Math.max(1, Math.ceil(items.length / per));
  return { pages, visible: items.slice(page * per, page * per + per) };
}

const two = (n: number) => String(n).padStart(2, "0");

/* ---------- Índice: lista editorial, como o sumário de um livro ---------- */

export function Indice({ songs, onPick }: Props) {
  const [ref, { h }] = useBox<HTMLDivElement>();
  const [page, setPage] = useState(0);
  const row = Math.max(52, Math.min(78, h / 5.5));
  const capacity = Math.max(1, Math.floor(h / row));
  const per = songs.length > capacity ? capacity - 1 : capacity;
  const { pages, visible } = paginate(songs, per, page);

  useEffect(() => setPage(0), [songs]);

  useLayoutEffect(() => {
    if (!visible.length) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ defaults: { ease: "power3.out" } })
        .fromTo(".rule", { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: "expo.inOut", stagger: 0.07 }, 0)
        .fromTo(".indice-n", { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: 1, stagger: 0.07 }, 0.25)
        .fromTo(".thumb", { scale: 0, rotate: -120 }, { scale: 1, rotate: 0, duration: 1.2, ease: "back.out(1.4)", stagger: 0.07 }, 0.3)
        .fromTo(".indice-text > *", { opacity: 0, x: 18, filter: "blur(8px)" }, { opacity: 1, x: 0, filter: "blur(0px)", duration: 1.2, stagger: 0.05 }, 0.35)
        .fromTo(".pager", { opacity: 0 }, { opacity: 1, duration: 0.8 }, 0.8);
    }, ref);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songs, page, per]);

  return (
    <div ref={ref} className="results indice" style={{ ["--row" as string]: `${row}px` }}>
      <ol>
        {visible.map((song, i) => (
          <li key={song.id}>
            <button type="button" className="result indice-row" onClick={(e) => onPick(song, e.currentTarget)}>
              <span className="indice-n">{two(page * per + i + 1)}</span>
              <img className="thumb" src={coverAt(song.cover, 100)} alt="" draggable={false} />
              <span className="indice-text">
                <span className="indice-title">{song.title}</span>
                <span className="indice-artist">{song.artist}</span>
              </span>
            </button>
            <span className="rule" aria-hidden="true" />
          </li>
        ))}
      </ol>
      <Pager page={page} pages={pages} onNext={() => setPage((p) => (p + 1) % pages)} />
    </div>
  );
}

/* ---------- Discos: as capas viram discos que giram devagar ---------- */

function discLayout(w: number, h: number, count: number) {
  const gap = 14;
  const label = 46;
  const reserve = 34; // linha do "mais"
  let best = { cols: 2, size: 60, cap: 1, score: -1 };
  for (let cols = 2; cols <= 6; cols++) {
    const size = Math.min(170, (w - gap * (cols - 1)) / cols);
    if (size < 56) continue;
    const rows = Math.floor((h - reserve + gap) / (size + label + gap));
    const cap = cols * rows;
    if (!cap) continue;
    const score = Math.min(cap, count, 8) * 1000 + size;
    if (score > best.score) best = { cols, size, cap, score };
  }
  return best;
}

export function Discos({ songs, onPick }: Props) {
  const [ref, { w, h }] = useBox<HTMLDivElement>();
  const [page, setPage] = useState(0);
  const layout = discLayout(w, h, songs.length);
  const { pages, visible } = paginate(songs, layout.cap, page);

  useEffect(() => setPage(0), [songs]);

  useLayoutEffect(() => {
    if (!visible.length) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ defaults: { ease: "expo.out" } })
        .fromTo(
          ".disc",
          { scale: 0.2, rotate: -220, opacity: 0, filter: "blur(10px)" },
          { scale: 1, rotate: 0, opacity: 1, filter: "blur(0px)", duration: 1.6, stagger: { each: 0.09, from: "center", grid: "auto" } },
          0,
        )
        .fromTo(".disc-label > *", { opacity: 0, y: 8, filter: "blur(6px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 1.1, stagger: 0.04 }, 0.5)
        .fromTo(".pager", { opacity: 0 }, { opacity: 1, duration: 0.8 }, 0.9);
      // Giro lento e contínuo, como um disco na vitrola.
      gsap.utils.toArray<HTMLElement>(".disc .thumb").forEach((el, i) => {
        gsap.to(el, { rotate: i % 2 ? -360 : 360, duration: 40 + i * 3, ease: "none", repeat: -1 });
      });
    }, ref);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songs, page, layout.cap, layout.cols]);

  return (
    <div ref={ref} className="results discos" style={{ ["--cols" as string]: layout.cols, ["--disc" as string]: `${layout.size}px` }}>
      <ul>
        {visible.map((song) => (
          <li key={song.id}>
            <button type="button" className="result disc-item" onClick={(e) => onPick(song, e.currentTarget)}>
              <span className="disc">
                <img className="thumb" src={coverAt(song.cover, 300)} alt="" draggable={false} />
              </span>
              <span className="disc-label">
                <span className="disc-title">{song.title}</span>
                <span className="disc-artist">{song.artist}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Pager page={page} pages={pages} onNext={() => setPage((p) => (p + 1) % pages)} />
    </div>
  );
}

/* ---------- Poema: os resultados viram um parágrafo para ler ---------- */

export function Poema({ songs, onPick }: Props) {
  const [ref, { w, h }] = useBox<HTMLDivElement>();
  const textRef = useRef<HTMLParagraphElement>(null);
  const [start, setStart] = useState(0);
  // null enquanto mede: tudo é desenhado invisível e contamos o que cabe.
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => setStart(0), [songs]);
  const [pass, setPass] = useState(0);
  useEffect(() => {
    setCount(null);
    setPass((n) => n + 1);
  }, [songs, start, w, h]);

  // Como o texto corre em linha, cortar depois do item k não muda nada antes dele:
  // basta ver quantos itens terminam dentro do parágrafo.
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || count !== null) return;
    const limit = el.getBoundingClientRect().bottom + 1;
    const items = Array.from(el.querySelectorAll<HTMLElement>(".poema-item"));
    let fits = 0;
    for (const item of items) {
      const rects = item.getClientRects();
      const last = rects[rects.length - 1];
      if (last && last.bottom <= limit) fits++;
      else break;
    }
    setCount(Math.max(1, fits));
  }, [count, pass]);

  const settled = count !== null;
  const shown = count ?? songs.length - start;

  useLayoutEffect(() => {
    if (!settled || !shown) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ defaults: { ease: "power3.out" } })
        .fromTo(".poema-item", { opacity: 0, filter: "blur(12px)", scale: 0.94 }, { opacity: 1, filter: "blur(0px)", scale: 1, duration: 1.4, stagger: 0.12 }, 0)
        .fromTo(".sep", { opacity: 0 }, { opacity: 1, duration: 1, stagger: 0.12 }, 0.4)
        .fromTo(".thumb", { scale: 0 }, { scale: 1, duration: 1, ease: "back.out(1.6)", stagger: 0.12 }, 0.2)
        .fromTo(".pager", { opacity: 0 }, { opacity: 1, duration: 0.8 }, 0.9);
    }, ref);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, start, shown]);

  const visible = songs.slice(start, start + shown);
  const more = start + shown < songs.length || start > 0;

  return (
    <div ref={ref} className="results poema">
      <p ref={textRef} className="poema-text" style={{ visibility: settled ? "visible" : "hidden" }}>
        {visible.map((song, i) => (
          <span key={song.id}>
            <button type="button" className="result poema-item" onClick={(e) => onPick(song, e.currentTarget)}>
              <img className="thumb" src={coverAt(song.cover, 100)} alt="" draggable={false} />
              <span className="poema-title">{song.title}</span>
              <span className="poema-artist">, {song.artist}</span>
            </button>
            {i < visible.length - 1 && <span className="sep"> · </span>}
          </span>
        ))}
      </p>
      {more && (
        <button type="button" className="link pager" onClick={() => setStart((s) => (s + shown >= songs.length ? 0 : s + shown))}>
          {start + shown < songs.length ? "mais" : "do início"}
        </button>
      )}
    </div>
  );
}
