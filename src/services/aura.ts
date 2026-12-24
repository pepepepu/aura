import { useSyncExternalStore } from "react";
import type { SoundProfile } from "../core/analysis";
import { trueLight } from "../core/chroma";
import { buildRitualAura, buildSynastryAura, buildTrackAura, parseRitualIds, parseSynastryIds, type Aura, type AuraField, type AuraTrackInput } from "../core/aura";
import type { Palette } from "../core/palette";
import type { Song } from "../core/song";
import { getSongs, hearSong, loadPalette, measureSong } from "./music";

export type AuraStatus = "closed" | "loading" | "listening" | "ready" | "missing" | "invalid" | "offline";

export interface AuraState {
  key: string | null;
  status: AuraStatus;
  songs: Song[];
  aura: Aura | null;
  field: AuraField | null;
  hues: string[];
}

export interface AuraTarget {
  key: string;
  ids: string[] | null;
}

interface AuraDependencies {
  findSongs: (ids: readonly string[], signal: AbortSignal) => Promise<(Song | null)[]>;
  readPalette: (song: Song) => Promise<Palette>;
  hear: (song: Song, signal: AbortSignal) => Promise<SoundProfile | null>;
  measure: (song: Song, signal: AbortSignal) => Promise<number>;
}

const CLOSED: AuraState = { key: null, status: "closed", songs: [], aura: null, field: null, hues: [] };
const SONG_ID = /^[1-9]\d{0,14}$/;
const MAX_KEPT = 12;

export function readTarget(pathname: string): AuraTarget | null {
  const [, kind, value, ...rest] = pathname.replace(/\/+$/, "").split("/");
  if (!["musica", "sinastria", "ritual"].includes(kind) || rest.length) return null;
  const key = `${kind}/${value ?? ""}`;
  if (kind === "sinastria") return { key, ids: parseSynastryIds(value) };
  if (kind === "ritual") return { key, ids: parseRitualIds(value) };
  return { key, ids: value && SONG_ID.test(value) ? [value] : null };
}

function build(inputs: AuraTrackInput[]): Aura {
  const [first, second, third] = inputs;
  if (third) return buildRitualAura([first, second, third]);
  return second ? buildSynastryAura([first, second]) : buildTrackAura(first);
}

export function createAuraSession({ findSongs, readPalette, hear, measure }: AuraDependencies) {
  let state = CLOSED;
  let target: AuraTarget | null = null;
  let controller: AbortController | null = null;
  const listeners = new Set<() => void>();
  const kept = new Map<string, AuraState>();

  const update = (next: AuraState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  const run = async ({ key, ids }: AuraTarget, known: readonly Song[]) => {
    controller?.abort();
    const current = new AbortController();
    controller = current;
    const { signal } = current;
    if (!ids) {
      update({ ...CLOSED, key, status: "invalid" });
      return;
    }
    const ready = kept.get(key);
    if (ready) {
      update(ready);
      return;
    }
    update({ ...CLOSED, key, status: "loading" });
    let songs = ids.map((id) => known.find((song) => song.id === id) ?? null);
    if (songs.includes(null)) {
      try {
        songs = await findSongs(ids, signal);
      } catch {
        if (!signal.aborted) update({ ...CLOSED, key, status: "offline" });
        return;
      }
      if (signal.aborted) return;
    }
    const found = songs.filter((song): song is Song => song !== null);
    if (found.length !== ids.length) {
      update({ ...CLOSED, key, status: "missing" });
      return;
    }
    update({ ...CLOSED, key, status: "listening", songs: found });
    const palettesJob = Promise.all(found.map(readPalette));
    const soundsJob = Promise.all(found.map((song) => hear(song, signal)));
    const durationsJob = Promise.all(found.map((song) => measure(song, signal)));
    const palettes = await palettesJob;
    if (signal.aborted) return;
    const inputs = found.map(({ id, title, artist, durationMs }, i): AuraTrackInput => ({ song: { id, title, artist }, duration: durationMs / 1000, sound: null, palette: palettes[i] }));
    const { field } = build(inputs);
    const hues = palettes.map(({ dominant }) => trueLight(dominant, field.polarity));
    update({ ...state, field, hues });
    const [sounds, durations] = await Promise.all([soundsJob, durationsJob]);
    if (signal.aborted) return;
    const aura = build(inputs.map((input, i) => ({ ...input, sound: sounds[i], duration: durations[i] })));
    const finished: AuraState = { key, status: "ready", songs: found, aura, field: aura.field, hues };
    if (found.every((song, i) => !song.previewUrl || sounds[i])) {
      kept.set(key, finished);
      if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
    }
    update(finished);
  };

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open(next: AuraTarget, known: readonly Song[] = []): void {
      if (target?.key === next.key) return;
      target = next;
      void run(next, known);
    },
    retry(): void {
      if (target && state.status === "offline") void run(target, []);
    },
    close(): void {
      target = null;
      controller?.abort();
      controller = null;
    },
  };
}

export type AuraSession = ReturnType<typeof createAuraSession>;

export const auraSession = createAuraSession({ findSongs: getSongs, readPalette: loadPalette, hear: hearSong, measure: measureSong });

export function useAura(session: AuraSession = auraSession): AuraState {
  return useSyncExternalStore(session.subscribe, session.getState, session.getState);
}
