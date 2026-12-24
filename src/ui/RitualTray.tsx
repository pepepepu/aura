import { useRef } from "react";
import type { Song } from "../core/song";
import { Cover } from "./Cover";

interface RitualTrayProps {
  slots: readonly (Song | null)[];
  notice: string | null;
  onRemove: (index: number) => void;
  onReveal: (button: HTMLElement) => void;
}

export function RitualTray({ slots, notice, onRemove, onReveal }: RitualTrayProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const chosen = slots.filter(Boolean).length;
  const complete = chosen === slots.length;

  const remove = (index: number) => {
    onRemove(index);
    listRef.current?.focus({ preventScroll: true });
  };

  return (
    <section className="ritual-tray" aria-label="Seu ritual" data-part="tray">
      <p className="sr-only" role="status">
        {notice ?? (complete ? "Ritual completo" : `${chosen} de ${slots.length} músicas escolhidas`)}
      </p>
      {notice && (
        <p key={notice} className="ritual-notice" aria-hidden="true" data-part={`status:${notice}`}>
          {notice}
        </p>
      )}
      <ol className="slots" ref={listRef} tabIndex={-1} aria-label="Passos do ritual">
        {slots.map((song, i) => (
          <li key={i} className="slot" data-filled={song ? true : undefined}>
            {song ? (
              <button type="button" className="slot-remove" aria-label={`Remover ${song.title} do passo 0${i + 1}`} title={`Remover ${song.title}`} onClick={() => remove(i)}>
                <Cover key={song.id} className="slot-cover" cover={song.cover} size={200} part={`cover:${i}:${song.id}`} />
              </button>
            ) : (
              <span className="slot-step">{`0${i + 1}`}</span>
            )}
          </li>
        ))}
      </ol>
      {complete ? (
        <button key="reveal" type="button" className="reveal-button" data-part="status:reveal" onClick={(event) => onReveal(event.currentTarget)}>
          <span className="reveal-label">Revelar aura →</span>
        </button>
      ) : (
        <p key="count" className="ritual-count micro" aria-hidden="true">
          {`${chosen} / ${slots.length}`}
        </p>
      )}
    </section>
  );
}
