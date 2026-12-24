import type { ReactNode } from "react";
import { useReturn } from "./useReturn";

export function TopBar({ children }: { children?: ReactNode }) {
  const back = useReturn();
  return (
    <nav className="top-bar" aria-label="Ações">
      <button type="button" className="text-button" onClick={back}>
        <span>← Voltar</span>
      </button>
      {children && <div className="top-actions">{children}</div>}
    </nav>
  );
}
