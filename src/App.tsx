import { Navigate, Route, Routes } from "react-router-dom";
import Aura from "./pages/Aura";
import Legal from "./pages/Legal";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Aura />} />
      <Route path="/dna/:id" element={<Aura />} />
      <Route path="/privacidade" element={<Legal />} />
      <Route path="/privacy-policy" element={<Navigate to="/privacidade" replace />} />
      <Route path="/terms-and-conditions" element={<Navigate to="/privacidade" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
