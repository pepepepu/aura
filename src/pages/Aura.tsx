import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import type { Song } from "../core/song";
import { getSong } from "../services/music";
import { DnaStage } from "./DnaStage";
import { Search, type Origin } from "./Search";

interface NavState {
  song?: Song;
  origin?: Origin;
}

/** Busca em "/" e DNA em "/dna/:id". O link do DNA abre direto e pede um toque para revelar. */
export default function Aura() {
  const { id } = useParams();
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

  if (!id) {
    return <Search onPick={(song, origin) => navigate(`/dna/${song.id}`, { state: { song, origin } satisfies NavState })} />;
  }

  const song = fromState ?? (loaded?.id === id ? loaded.song : undefined);
  if (song === undefined) return <main className="screen center-note" aria-busy="true" />;
  if (song === null) {
    return (
      <main className="screen center-note">
        <p>Não encontrei essa música.</p>
        <Link className="link" to="/">
          buscar outra
        </Link>
      </main>
    );
  }
  return <DnaStage key={song.id} song={song} origin={fromState ? state.origin : undefined} auto={Boolean(fromState)} onBack={() => navigate("/")} />;
}
