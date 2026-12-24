import { useState } from "react";
import type { AuraTrack } from "../core/aura";
import type { Song } from "../core/song";
import { Cover } from "./Cover";
import type { Listening } from "./useListening";

interface TrackListProps {
  songs: readonly Song[];
  tracks: readonly AuraTrack[] | null;
  listening: Listening;
  onListen: (song: Song) => void;
}

const isActive = (song: Song, { url }: Listening) => song.previewUrl !== null && song.previewUrl === url;

export function TrackList({ songs, tracks, listening, onListen }: TrackListProps) {
  const [picked, setPicked] = useState(() => Math.max(0, songs.findIndex((song) => isActive(song, listening))));
  const several = songs.length > 1;
  const song = songs[picked];
  const playing = isActive(song, listening) && listening.state === "playing";
  const action = playing ? "Pausar" : "Ouvir";

  const pick = (index: number) => {
    setPicked(index);
    onListen(songs[index]);
  };

  return (
    <section className="tracks" aria-label={["Música", "Músicas do encontro", "Músicas do ritual"][songs.length - 1]} data-several={several || undefined}>
      {several ? (
        <div className="track-steps" role="group" aria-label="Escolher a faixa">
          {songs.map(({ id, title, cover }, i) => (
            <button key={id} type="button" className="track-step" aria-pressed={i === picked} aria-label={`0${i + 1}, ${title}`} onClick={() => pick(i)}>
              <Cover className="track-cover" cover={cover} size={200} />
            </button>
          ))}
        </div>
      ) : (
        <Cover className="track-cover" cover={song.cover} size={200} />
      )}
      <div key={song.id} className="track-text">
        <p className="track-title">
          {several && <span className="track-number">{`0${picked + 1}`}</span>}
          {song.title}
        </p>
        <p className="track-line">
          <span className="track-artist">{song.artist}</span>
          {tracks?.[picked]?.source === "seed" && <span className="track-note">só pela capa</span>}
        </p>
      </div>
      {song.previewUrl ? (
        <button type="button" className="text-button track-listen" aria-label={`${action} ${song.title}`} onClick={() => onListen(song)}>
          <span>{action}</span>
        </button>
      ) : (
        <span className="top-note">Sem prévia</span>
      )}
    </section>
  );
}
