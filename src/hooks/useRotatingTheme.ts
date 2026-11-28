import { useEffect, useState } from "react";
import { themes } from "../styles/themes";

/** Alterna entre os temas padrão do Aura enquanto não há cores próprias na tela. */
export function useRotatingTheme(intervalMs = 12000) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % themes.length), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return themes[index];
}
