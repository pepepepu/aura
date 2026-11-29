import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import { gsap } from "gsap";
import { initAtmosphere } from "./ui/atmosphere";
import "./styles/aura.css";

gsap.config({ nullTargetWarn: false });
initAtmosphere();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
