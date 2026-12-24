import { useSyncExternalStore } from "react";
import { encodeRitualIds, encodeSynastryIds, RITUAL_SIZE, SYNASTRY_SIZE, type AuraField } from "../core/aura";
import { HOME_FIELD, homeFieldFor, type SlottedCover } from "../core/home";
import type { Palette } from "../core/palette";
import type { Song } from "../core/song";
import { loadPalette, searchSongs } from "./music";

export type TrayKind = "synastry" | "ritual";
export type HomeMode = "track" | TrayKind;
export type Slots = (Song | null)[];
export type SearchStatus = "idle" | "loading" | "ready" | "empty" | "error";
export type AddResult = "added" | "duplicate" | "full";

export interface HomeState {
  mode: HomeMode;
  active: boolean;
  query: string;
  status: SearchStatus;
  results: Song[];
  trays: Record<TrayKind, Slots>;
  slots: Slots;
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
  duplicate: { synastry: "Essa música já está no encontro.", ritual: "Essa música já está no ritual." },
  full: "Toque em uma capa para trocar.",
};

const trayOf = (mode: HomeMode): TrayKind => (mode === "synastry" ? "synastry" : "ritual");
const emptySlots = (size: number): Slots => new Array<Song | null>(size).fill(null);

export const isSearching = ({ query }: Pick<HomeState, "query">) => query.trim().length >= MIN_QUERY;

export const abandons = ({ active, query }: Pick<HomeState, "active" | "query">, { held, focused }: { held: boolean; focused: boolean }) => active && query.trim() === "" && !held && focused;

export function trayPath(slots: readonly (Song | null)[]): string | null {
  if (slots.includes(null)) return null;
  const ids = slots.map((song) => song!.id);
  const synastry = encodeSynastryIds(ids);
  if (synastry !== null) return `/sinastria/${synastry}`;
  const ritual = encodeRitualIds(ids);
  return ritual === null ? null : `/ritual/${ritual}`;
}

export function createHomeStore({ search, readPalette }: HomeDependencies) {
  const trays = { synastry: emptySlots(SYNASTRY_SIZE), ritual: emptySlots(RITUAL_SIZE) };
  let state: HomeState = {
    mode: "track",
    active: false,
    query: "",
    status: "idle",
    results: [],
    trays,
    slots: trays.ritual,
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

  const currentField = ({ mode, slots, active }: Pick<HomeState, "mode" | "slots" | "active">): AuraField => {
    const ritual = mode !== "track";
    const seats = slots.length;
    const searching = active;
    const covers = slots.flatMap((song, slot): SlottedCover[] => {
      const palette = ritual && song ? palettes.get(song.id) : undefined;
      return song && palette ? [{ id: song.id, palette, slot }] : [];
    });
    if (covers.length) return homeFieldFor({ ritual, seats, searching, covers });
    const key = searching ? `${mode}:busca` : mode;
    const known = quiet.get(key) ?? homeFieldFor({ ritual, seats, searching, covers });
    quiet.set(key, known);
    return known;
  };

  const place = (slots: Slots) => {
    update({ slots, trays: { ...state.trays, [trayOf(state.mode)]: slots }, notice: null, field: currentField({ ...state, slots }) });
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
      const slots = state.trays[trayOf(mode)];
      update({ mode, slots, notice: null, field: currentField({ ...state, mode, slots }) });
    },
    setQuery(query: string) {
      const changed = query.trim() !== state.query.trim();
      const active = state.active || query.trim() !== "";
      update({ query, active, notice: null, field: active === state.active ? state.field : currentField({ ...state, active }) });
      if (!changed) return;
      cancelSearch();
      if (!isSearching(state)) {
        const blank = query.trim() === "";
        if (blank) visit.scroll = 0;
        update({ results: blank ? [] : state.results, status: "idle" });
        return;
      }
      update({ status: "loading" });
      timer = setTimeout(() => {
        timer = null;
        void runSearch(query.trim());
      }, SEARCH_DELAY_MS);
    },
    leave() {
      if (!state.active) return;
      cancelSearch();
      visit.scroll = 0;
      update({ active: false, query: "", results: [], status: "idle", notice: null, field: currentField({ ...state, active: false }) });
    },
    retry() {
      if (!isSearching(state)) return;
      cancelSearch();
      void runSearch(state.query.trim());
    },
    add(song: Song): AddResult {
      if (state.slots.some((chosen) => chosen?.id === song.id)) {
        update({ notice: NOTICES.duplicate[trayOf(state.mode)] });
        return "duplicate";
      }
      const index = state.slots.indexOf(null);
      if (index < 0) {
        update({ notice: NOTICES.full });
        return "full";
      }
      place(state.slots.map((chosen, i) => (i === index ? song : chosen)));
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
      place(state.slots.map((chosen, i) => (i === index ? null : chosen)));
    },
  };
}

export type HomeStore = ReturnType<typeof createHomeStore>;

export const homeStore = createHomeStore({ search: searchSongs, readPalette: loadPalette });

export function useHome(store: HomeStore = homeStore): HomeState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}
