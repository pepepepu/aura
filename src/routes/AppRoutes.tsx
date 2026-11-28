import { Navigate, Route, Routes } from "react-router-dom";
import { Compatibilidade, PrivacyPolicy, SplashScreen, Tarot, TermsAndConditions } from "../pages";

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<SplashScreen />} />
      <Route path="/compatibilidade" element={<Compatibilidade />} />
      <Route path="/tarot" element={<Tarot />} />
      <Route path="/privacy-policy" element={<PrivacyPolicy />} />
      <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export default AppRoutes;
