import { useRef } from "react";
import type { Song } from "../core/song";
import { SLOT_NAMES } from "../services/home";
import { coverAt } from "../services/music";
import { IconClose } from "./Icons";

interface RitualTrayProps {
  slots: readonly (Song | null)[];
  notice: string | null;
  onRemove: (index: number) => void;
  onReveal: () => void;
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
    <section className="ritual-tray" aria-label="Seu ritual">
      <ol className="slots" ref={listRef} tabIndex={-1}>
        {slots.map((song, i) => (
          <li key={SLOT_NAMES[i]} className="slot" data-filled={song ? true : undefined}>
            <span className="slot-row">
              {song?.cover ? <img key={song.id} className="slot-cover" src={coverAt(song.cover, 200)} alt="" width={52} height={52} draggable={false} /> : <span className="slot-cover" aria-hidden="true" />}
              {song && (
                <button type="button" className="slot-remove" aria-label={`Tirar ${song.title} do ritual`} onClick={() => remove(i)}>
                  <IconClose />
                </button>
              )}
            </span>
            <span className="slot-text">
              <span className="slot-name">{SLOT_NAMES[i]}</span>
              <span className="slot-title">{song ? song.title : "à espera"}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="ritual-action">
        <p className="ritual-status" role="status">
          {notice ?? (complete ? "Seu ritual está completo." : `${chosen} de ${slots.length} músicas escolhidas`)}
        </p>
        <button type="button" className="reveal-button" disabled={!complete} onClick={onReveal}>
          Revelar aura
        </button>
      </div>
    </section>
  );
}
