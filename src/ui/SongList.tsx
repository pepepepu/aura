import type { Song } from "../core/song";
import { SLOT_NAMES } from "../services/home";
import { coverAt } from "../services/music";

interface SongListProps {
  songs: Song[];
  slots?: readonly (Song | null)[];
  onPick: (song: Song, button: HTMLButtonElement) => void;
}

export function SongList({ songs, slots, onPick }: SongListProps) {
  return (
    <ul className="song-list" data-part={`list:${songs.length}:${songs[0]?.id ?? ""}`}>
      {songs.map((song) => {
        const slot = slots?.findIndex((chosen) => chosen?.id === song.id) ?? -1;
        return (
          <li key={song.id} data-item="">
            <button type="button" className="song" data-song={song.id} data-chosen={slot >= 0 || undefined} onClick={(event) => onPick(song, event.currentTarget)}>
              {song.cover ? <img className="song-cover" src={coverAt(song.cover, 200)} alt="" width={60} height={60} draggable={false} /> : <span className="song-cover" />}
              <span className="song-text">
                <span className="song-title">{song.title}</span>
                <span className="song-artist">{song.artist}</span>
              </span>
              {slot >= 0 && (
                <span className="song-slot" data-part={`mark:${song.id}:${slot}`}>
                  {`0${slot + 1} · ${SLOT_NAMES[slot]}`}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
