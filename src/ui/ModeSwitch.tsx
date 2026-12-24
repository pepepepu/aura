import type { HomeMode } from "../services/home";

const MODES: { id: HomeMode; label: string }[] = [
  { id: "track", label: "Uma música" },
  { id: "ritual", label: "Ritual de 3" },
];

export function ModeSwitch({ mode, onChange }: { mode: HomeMode; onChange: (mode: HomeMode) => void }) {
  return (
    <div className="mode-switch" role="group" aria-label="Modo de leitura">
      {MODES.map(({ id, label }) => (
        <button key={id} type="button" className="mode-option" aria-pressed={mode === id} onClick={() => onChange(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}
