import { useRef } from "react";
import type { Song } from "../core/song";
import { SLOT_NAMES } from "../services/home";
import { coverAt } from "../services/music";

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
  const status = notice ?? (complete ? "Seu ritual está completo." : `${chosen} de ${slots.length} músicas escolhidas`);

  const remove = (index: number) => {
    onRemove(index);
    listRef.current?.focus({ preventScroll: true });
  };

  return (
    <section className="ritual-tray" aria-label="Seu ritual" data-part="tray">
      <ol className="slots" ref={listRef} tabIndex={-1}>
        {slots.map((song, i) => (
          <li key={SLOT_NAMES[i]} className="slot" data-filled={song ? true : undefined}>
            <span className="slot-frame">
              {song?.cover && <img key={song.id} className="slot-cover" data-part={`cover:${i}:${song.id}`} src={coverAt(song.cover, 200)} alt="" width={48} height={48} draggable={false} />}
            </span>
            <span className="slot-step">{`0${i + 1}`}</span>
            <span key={`acao:${song?.id ?? ""}`} className="slot-note" data-part={`note:${i}:${song?.id ?? ""}`}>
              {song ? <span className="slot-release">tirar</span> : SLOT_NAMES[i]}
            </span>
            <span key={`titulo:${song?.id ?? ""}`} className="slot-title" data-part={`title:${i}:${song?.id ?? ""}`}>
              {song ? song.title : "à espera"}
            </span>
            {song && <button type="button" className="slot-remove" aria-label={`Tirar ${song.title} do ritual`} onClick={() => remove(i)} />}
          </li>
        ))}
      </ol>
      <div className="ritual-action">
        <p className="ritual-status" role="status">
          <span key={status} data-part={`status:${status}`}>
            {status}
          </span>
        </p>
        <button type="button" className="reveal-button" disabled={!complete} data-awake={complete || undefined} onClick={(event) => onReveal(event.currentTarget)}>
          <span className="reveal-label">Revelar aura →</span>
        </button>
      </div>
    </section>
  );
}
