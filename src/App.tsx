import { Navigate, useLocation } from "react-router-dom";
import Aura from "./pages/Aura";
import { redirectOf } from "./services/routes";

export default function App() {
  const { pathname } = useLocation();
  const next = redirectOf(pathname);
  return next === null ? <Aura /> : <Navigate to={next} replace />;
}
