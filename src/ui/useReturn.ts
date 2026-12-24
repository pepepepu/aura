import { useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";

export function useReturn(): () => void {
  const navigate = useNavigate();
  const used = useRef(false);
  return useCallback(() => {
    if (used.current) return;
    used.current = true;
    const position = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (position > 0) navigate(-1);
    else navigate("/", { replace: true });
  }, [navigate]);
}
