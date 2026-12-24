import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Route, Routes, useLocation, useNavigate, type Location } from "react-router-dom";
import type { AuraField as AuraFieldModel } from "../core/aura";
import type { Song } from "../core/song";
import { auraSession, readTarget, useAura } from "../services/aura";
import { isFilming, watchFilming } from "../services/card";
import { homeStore } from "../services/home";
import { preview } from "../services/preview";
import { auraPath } from "../services/share";
import { tintAtmosphere } from "../ui/atmosphere";
import { AuraField, type AuraPulse } from "../ui/AuraField";
import { filmTexture } from "../ui/film";
import { condense, dissolve } from "../ui/passage";
import { useListening } from "../ui/useListening";
import Legal from "./Legal";
import { Reading } from "./Reading";
import { Search } from "./Search";

interface Arrival {
  songs?: Song[];
}

const readHomeField = () => homeStore.getState().field;
const songsOf = (location: Location) => (location.state as Arrival | null)?.songs ?? [];

export default function Aura() {
  const location = useLocation();
  const navigate = useNavigate();
  const [shown, setShown] = useState(location);
  const [pulse, setPulse] = useState<AuraPulse | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const filmRef = useRef<HTMLDivElement>(null);
  const arrivedRef = useRef(shown.pathname);
  const target = useMemo(() => readTarget(location.pathname), [location.pathname]);
  const session = useAura();
  const homeField = useSyncExternalStore(homeStore.subscribe, readHomeField, readHomeField);
  const listening = useListening();
  const filming = useSyncExternalStore(watchFilming, isFilming, isFilming);

  const [field, setField] = useState<AuraFieldModel>(homeField);
  const wanted = target ? (session.key === target.key ? session.field : null) : location.pathname === "/" ? homeField : null;
  if (wanted && wanted !== field) setField(wanted);

  const sound = useMemo(() => {
    const { aura, songs } = session;
    const index = songs.findIndex((song) => song.previewUrl && song.previewUrl === listening.url);
    return aura?.tracks[index] ?? null;
  }, [session, listening.url]);

  useLayoutEffect(() => {
    if (filmRef.current) filmRef.current.style.backgroundImage = filmTexture();
  }, []);

  useLayoutEffect(() => {
    if (target) {
      if (preview.url && !songsOf(location).some((song) => song.previewUrl === preview.url)) preview.stop(0.6);
      auraSession.open(target, songsOf(location));
      return;
    }
    auraSession.close();
    preview.stop(0.6);
  }, [target, location]);

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page || location.key === shown.key) return;
    if (location.pathname === shown.pathname) {
      setShown(location);
      condense(page);
      return;
    }
    return dissolve(page, () => setShown(location));
  }, [location, shown]);

  useLayoutEffect(() => {
    if (arrivedRef.current === shown.pathname) return;
    arrivedRef.current = shown.pathname;
    if (pageRef.current) condense(pageRef.current);
  }, [shown.pathname]);

  useEffect(() => () => preview.stop(0), []);

  const open = useCallback(
    (songs: Song[], origin: Element) => {
      const { left, top, width, height } = origin.getBoundingClientRect();
      setPulse({ x: (left + width / 2) / window.innerWidth, y: (top + height / 2) / window.innerHeight });
      preview.play(songs.find((song) => song.previewUrl)?.previewUrl ?? null);
      navigate(auraPath(songs.map((song) => song.id)), { state: { songs } satisfies Arrival });
    },
    [navigate],
  );

  return (
    <div className="sky">
      <div className="sky-field">
        <AuraField paused={filming} field={field} pulse={pulse} sound={sound} getAudioTime={preview.getTime} onTint={tintAtmosphere} />
      </div>
      <div ref={pageRef} className="page" inert={location.pathname !== shown.pathname}>
        <Routes location={shown}>
          <Route path="/" element={<Search onPick={open} />} />
          <Route path="/musica/:id" element={<Reading key={shown.pathname} />} />
          <Route path="/sinastria/:ids" element={<Reading key={shown.pathname} />} />
          <Route path="/ritual/:ids" element={<Reading key={shown.pathname} />} />
          <Route path="/privacidade" element={<Legal />} />
        </Routes>
      </div>
      <div ref={filmRef} className="sky-film" aria-hidden="true" />
    </div>
  );
}
