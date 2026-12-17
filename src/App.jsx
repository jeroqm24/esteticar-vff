import React, { useState, useEffect, lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import LandingV2 from "./components/v2/LandingV2";

const LandingPage = lazy(() => import("./components/LandingPage"));

const PortfolioPage = lazy(() => import("./components/PortfolioPage"));
const MiCarro = lazy(() => import("./components/v2/MiCarro"));
const Privacidad = lazy(() => import("./components/v2/Privacidad"));
const ServicePage = lazy(() => import("./components/v2/ServicePage"));
const Panel = lazy(() => import("./components/panel/Panel"));
const AdminDashboard = lazy(() => import("./components/admin/AdminDashboard"));

function App() {
  const [adminMode, setAdminMode] = useState(false);

  useEffect(() => {
    const openAdmin = () => setAdminMode(true);
    window.addEventListener('open-admin', openAdmin);
    return () => window.removeEventListener('open-admin', openAdmin);
  }, []);

  return (
    <Router>
      {adminMode && (
        <div className="fixed inset-0 z-[200] bg-ec-cream overflow-hidden">
          <Suspense fallback={null}>
            <AdminDashboard onClose={() => setAdminMode(false)} />
          </Suspense>
        </div>
      )}
      <Suspense fallback={<div className="fixed inset-0 bg-ec-cream" />}>
      <Routes>
        <Route path="/" element={<LandingV2 />} />
        <Route path="/clasica" element={<LandingPage />} />
        <Route path="/portafolio" element={<PortfolioPage />} />
        <Route path="/mi-carro/:token" element={<MiCarro />} />
        <Route path="/privacidad" element={<Privacidad />} />
        <Route path="/servicios/:id" element={<ServicePage />} />
        <Route path="/hoy" element={<Panel />} />
        <Route path="/admin" element={<Panel />} />
        <Route path="/admin/completo" element={
          <div className="fixed inset-0 bg-ec-cream overflow-hidden">
            <AdminDashboard onClose={() => { }} />
          </div>
        } />
      </Routes>
      </Suspense>
    </Router>
  );
}

export default App;