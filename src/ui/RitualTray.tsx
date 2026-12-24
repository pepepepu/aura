import { useRef } from "react";
import type { Song } from "../core/song";
import type { TrayKind } from "../services/home";
import { Cover } from "./Cover";

interface RitualTrayProps {
  kind: TrayKind;
  slots: readonly (Song | null)[];
  notice: string | null;
  onRemove: (index: number) => void;
  onReveal: (button: HTMLElement) => void;
}

const COPY: Record<TrayKind, { label: string; steps: string; done: string; action: string }> = {
  synastry: { label: "Seu encontro", steps: "Passos do encontro", done: "Encontro completo", action: "Revelar encontro →" },
  ritual: { label: "Seu ritual", steps: "Passos do ritual", done: "Ritual completo", action: "Revelar aura →" },
};

export function RitualTray({ kind, slots, notice, onRemove, onReveal }: RitualTrayProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const chosen = slots.filter(Boolean).length;
  const copy = COPY[kind];
  const complete = chosen === slots.length;

  const remove = (index: number) => {
    onRemove(index);
    listRef.current?.focus({ preventScroll: true });
  };

  return (
    <section className="ritual-tray" aria-label={copy.label} data-part={`tray:${kind}`}>
      <p className="sr-only" role="status">
        {notice ?? (complete ? copy.done : `${chosen} de ${slots.length} músicas escolhidas`)}
      </p>
      {notice && (
        <p key={notice} className="ritual-notice" aria-hidden="true" data-part={`status:${notice}`}>
          {notice}
        </p>
      )}
      <ol className="slots" ref={listRef} tabIndex={-1} aria-label={copy.steps}>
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
          <span className="reveal-label">{copy.action}</span>
        </button>
      ) : (
        <p key="count" className="ritual-count micro" aria-hidden="true">
          {`${chosen} / ${slots.length}`}
        </p>
      )}
    </section>
  );
}
