import { useEffect, useLayoutEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { parseRitualIds } from "../core/aura";
import type { Album, Song } from "../core/song";
import { getAlbum, getSong } from "../services/music";
import { HOME, settleAtmosphere } from "../ui/atmosphere";
import { DnaStage } from "./DnaStage";
import { Search, type Origin } from "./Search";

interface NavState {
  song?: Song;
  origin?: Origin;
  auto?: boolean;
}

function albumAsSong(album: Album, tracks: Song[]): Song {
  return {
    id: `album-${album.id}`,
    title: album.title,
    artist: album.artist,
    album: album.title,
    cover: album.cover,
    genre: "",
    previewUrl: tracks.find((t) => t.previewUrl)?.previewUrl ?? null,
    durationMs: tracks.reduce((sum, t) => sum + t.durationMs, 0),
  };
}

function AlbumRoute({ id }: { id: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const auto = Boolean((location.state as NavState | null)?.auto);
  const [data, setData] = useState<{ album: Album; songs: Song[] } | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    getAlbum(id)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [id]);

  if (data === undefined) return <main className="screen center-note" aria-busy="true" />;
  if (data === null) return <NotFound />;
  return (
    <DnaStage
      key={`album-${id}`}
      song={albumAsSong(data.album, data.songs)}
      album={{ album: data.album, tracks: data.songs }}
      auto={auto}
      onBack={() => navigate("/")}
    />
  );
}

function NotFound() {
  return (
    <main className="screen center-note">
      <p>Não encontrei essa música.</p>
      <Link className="link" to="/">
        buscar outra
      </Link>
    </main>
  );
}

function RitualRoute({ value }: { value: string }) {
  const ids = parseRitualIds(value);
  useLayoutEffect(() => settleAtmosphere(HOME), []);
  return (
    <main className="screen center-note">
      <h1 className="ritual-title">{ids ? "Seu ritual está guardado" : "Esse ritual não existe"}</h1>
      <p>{ids ? "As três músicas já estão reunidas. A leitura da sua aura chega em breve." : "O endereço precisa de três músicas diferentes."}</p>
      <Link className="touch-link" to="/">
        {ids ? "Voltar ao ritual" : "Voltar ao início"}
      </Link>
    </main>
  );
}

export default function Aura() {
  const { id, albumId, ritualIds } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as NavState;
  const fromState = state.song && state.song.id === id ? state.song : null;
  const [loaded, setLoaded] = useState<{ id: string; song: Song | null } | null>(null);

  useEffect(() => {
    if (!id || fromState) return;
    let alive = true;
    getSong(id)
      .then((song) => alive && setLoaded({ id, song }))
      .catch(() => alive && setLoaded({ id, song: null }));
    return () => {
      alive = false;
    };
  }, [id, fromState]);

  if (albumId) return <AlbumRoute id={albumId} />;
  if (ritualIds) return <RitualRoute value={ritualIds} />;

  if (!id) {
    return <Search onPick={(song, origin) => navigate(`/dna/${song.id}`, { state: { song, origin } satisfies NavState })} onReveal={navigate} />;
  }

  const song = fromState ?? (loaded?.id === id ? loaded.song : undefined);
  if (song === undefined) return <main className="screen center-note" aria-busy="true" />;
  if (song === null) return <NotFound />;
  return (
    <DnaStage
      key={song.id}
      song={song}
      origin={fromState ? state.origin : undefined}
      auto={Boolean(fromState)}
      onBack={() => navigate("/")}
      onAlbum={(albumId) => navigate(`/album/${albumId}`, { state: { auto: true } satisfies NavState })}
    />
  );
}
