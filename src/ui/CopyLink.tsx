import { useEffect, useRef, useState } from "react";
import { auraLink, copyText } from "../services/share";

const LABELS = { rest: "Copiar link", copied: "Link copiado", failed: "Não foi possível copiar" };
const FEEDBACK_MS = 2400;

export function CopyLink({ ids }: { ids: readonly string[] }) {
  const [state, setState] = useState<keyof typeof LABELS>("rest");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    const done = await copyText(auraLink(ids));
    if (timer.current !== null) clearTimeout(timer.current);
    setState(done ? "copied" : "failed");
    timer.current = setTimeout(() => setState("rest"), FEEDBACK_MS);
  };

  return (
    <>
      <button type="button" className="text-button" onClick={copy}>
        <span>{LABELS[state]}</span>
      </button>
      <span className="sr-only" role="status">
        {state === "rest" ? "" : LABELS[state]}
      </span>
    </>
  );
}
