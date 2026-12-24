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

export function TrackList({ songs, tracks, listening, onListen }: TrackListProps) {
  const ritual = songs.length > 1;
  return (
    <ol className="tracks" data-ritual={ritual || undefined}>
      {songs.map((song, i) => {
        const playing = song.previewUrl !== null && song.previewUrl === listening.url && listening.state === "playing";
        const action = playing ? "Pausar" : "Ouvir";
        return (
          <li key={song.id} className="track">
            {ritual && <span className="track-step">{`0${i + 1}`}</span>}
            <Cover className="track-cover" cover={song.cover} size={200} />
            <div className="track-text">
              <p className="track-title">{song.title}</p>
              <p className="track-line">
                <span className="track-artist">{song.artist}</span>
                {tracks?.[i]?.source === "seed" && <span className="track-note">{ritual ? "só pela capa" : "só pelas cores da capa"}</span>}
              </p>
            </div>
            {ritual && song.previewUrl && (
              <>
                <span className="track-state" data-playing={playing || undefined} aria-hidden="true">
                  <span>{action.toLowerCase()}</span>
                </span>
                <button type="button" className="track-listen" aria-label={`${action} ${song.title}`} onClick={() => onListen(song)} />
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}
