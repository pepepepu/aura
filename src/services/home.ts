import { useSyncExternalStore } from "react";
import { encodeRitualIds, RITUAL_SIZE, type AuraField } from "../core/aura";
import { HOME_FIELD, homeFieldFor, type SlottedCover } from "../core/home";
import type { Palette } from "../core/palette";
import type { Song } from "../core/song";
import { loadPalette, searchSongs } from "./music";

export type HomeMode = "track" | "ritual";
export type SearchStatus = "idle" | "loading" | "ready" | "empty" | "error";
export type AddResult = "added" | "duplicate" | "full";

export interface HomeState {
  mode: HomeMode;
  query: string;
  status: SearchStatus;
  results: Song[];
  slots: (Song | null)[];
  notice: string | null;
  field: AuraField;
}

interface HomeDependencies {
  search: (query: string, signal: AbortSignal) => Promise<Song[]>;
  readPalette: (song: Song) => Promise<Palette>;
}

export const SLOT_NAMES = ["Início", "Centro", "Fim"] as const;
export const MIN_QUERY = 2;
const SEARCH_DELAY_MS = 320;

const NOTICES = {
  duplicate: "Essa música já faz parte do seu ritual.",
  full: "Seu ritual já tem três músicas. Tire uma para trocar.",
};

export const isSearching = ({ query }: Pick<HomeState, "query">) => query.trim().length >= MIN_QUERY;

export function ritualPath(slots: readonly (Song | null)[]): string | null {
  const songs = slots.filter((song): song is Song => song !== null);
  const ids = encodeRitualIds(songs.map((song) => song.id));
  return ids === null ? null : `/ritual/${ids}`;
}

export function createHomeStore({ search, readPalette }: HomeDependencies) {
  let state: HomeState = {
    mode: "track",
    query: "",
    status: "idle",
    results: [],
    slots: new Array<Song | null>(RITUAL_SIZE).fill(null),
    notice: null,
    field: HOME_FIELD,
  };
  const listeners = new Set<() => void>();
  const palettes = new Map<string, Palette>();
  const visit = { entered: false, scroll: 0, opened: null as string | null };
  let controller: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const update = (patch: Partial<HomeState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  };

  const quiet = new Map<string, AuraField>([["track", HOME_FIELD]]);

  const currentField = ({ mode, slots, query }: Pick<HomeState, "mode" | "slots" | "query">): AuraField => {
    const ritual = mode === "ritual";
    const searching = isSearching({ query });
    const covers = slots.flatMap((song, slot): SlottedCover[] => {
      const palette = ritual && song ? palettes.get(song.id) : undefined;
      return song && palette ? [{ id: song.id, palette, slot }] : [];
    });
    if (covers.length) return homeFieldFor({ ritual, searching, covers });
    const key = searching ? `${mode}:busca` : mode;
    const known = quiet.get(key) ?? homeFieldFor({ ritual, searching, covers });
    quiet.set(key, known);
    return known;
  };

  const cancelSearch = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    controller?.abort();
    controller = null;
  };

  const runSearch = async (query: string) => {
    const current = new AbortController();
    controller = current;
    update({ status: "loading" });
    try {
      const results = await search(query, current.signal);
      if (current.signal.aborted) return;
      visit.scroll = 0;
      update({ results, status: results.length ? "ready" : "empty" });
    } catch {
      if (current.signal.aborted) return;
      update({ results: [], status: "error" });
    }
  };

  return {
    visit,
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setMode(mode: HomeMode) {
      if (mode === state.mode) return;
      update({ mode, notice: null, field: currentField({ ...state, mode }) });
    },
    setQuery(query: string) {
      const changed = query.trim() !== state.query.trim();
      const turned = isSearching({ query }) !== isSearching(state);
      update({ query, notice: null, field: turned ? currentField({ ...state, query }) : state.field });
      if (!changed) return;
      cancelSearch();
      if (!isSearching(state)) {
        visit.scroll = 0;
        update({ results: [], status: "idle" });
        return;
      }
      update({ status: "loading" });
      timer = setTimeout(() => {
        timer = null;
        void runSearch(query.trim());
      }, SEARCH_DELAY_MS);
    },
    retry() {
      if (!isSearching(state)) return;
      cancelSearch();
      void runSearch(state.query.trim());
    },
    add(song: Song): AddResult {
      if (state.slots.some((chosen) => chosen?.id === song.id)) {
        update({ notice: NOTICES.duplicate });
        return "duplicate";
      }
      const index = state.slots.indexOf(null);
      if (index < 0) {
        update({ notice: NOTICES.full });
        return "full";
      }
      const slots = state.slots.map((chosen, i) => (i === index ? song : chosen));
      update({ slots, notice: null, field: currentField({ ...state, slots }) });
      void readPalette(song).then((palette) => {
        palettes.set(song.id, palette);
        if (state.slots.some((chosen) => chosen?.id === song.id)) update({ field: currentField(state) });
      });
      return "added";
    },
    dismissNotice() {
      if (state.notice) update({ notice: null });
    },
    remove(index: number) {
      if (!state.slots[index]) return;
      const slots = state.slots.map((chosen, i) => (i === index ? null : chosen));
      update({ slots, notice: null, field: currentField({ ...state, slots }) });
    },
  };
}

export type HomeStore = ReturnType<typeof createHomeStore>;

export const homeStore = createHomeStore({ search: searchSongs, readPalette: loadPalette });

export function useHome(store: HomeStore = homeStore): HomeState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}
