import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import type { Song } from "../core/song";
import { coverAt } from "../services/music";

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
