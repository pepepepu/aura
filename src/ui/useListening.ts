import { useSyncExternalStore } from "react";
import { preview, type PreviewPlayer, type PreviewState } from "../services/preview";

export interface Listening {
  state: PreviewState;
  url: string | null;
}

export function useListening(player: PreviewPlayer = preview): Listening {
  const state = useSyncExternalStore(
    (notify) => player.subscribe(notify),
    () => player.state,
    () => player.state,
  );
  const url = useSyncExternalStore(
    (notify) => player.subscribe(notify),
    () => player.url,
    () => player.url,
  );
  return { state, url };
}
