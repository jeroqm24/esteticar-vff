import React, { useState, useEffect, lazy, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import AdminStats from "./AdminStats";
import AdminAppointments from "./AdminAppointments";
import AdminClients from "./AdminClients";
import AdminFinanzas from "./AdminFinanzas";
import AdminConversations from "./AdminConversations";
import AdminCancellations from "./AdminCancellations";
import AdminCosts from "./AdminCosts";
import AdminConfig from "./AdminConfig";
import AdminLeads from "./AdminLeads";
import AdminBirthdays from "./AdminBirthdays";
import AdminAnalytics from "./AdminAnalytics";
import AdminAgenda from "./AdminAgenda";
import AdminBlocks from "./AdminBlocks";
import CalendarSection from "../CalendarSection";
import { BRAND } from "../../lib/constants";
import { supabase } from "../../lib/supabase";

const AliadosAdmin = lazy(() => import("../../aliados/admin/AliadosAdmin"));

function AdminLogin({ onSuccess }) {
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => localStorage.getItem("ec_remember") !== "false");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pwd });
    setLoading(false);
    if (authError) {
      setError("Correo o contraseña incorrectos");
      setPwd("");
    } else {
      localStorage.setItem("ec_remember", rememberMe ? "true" : "false");
      sessionStorage.setItem("ec_session_alive", "1");
      onSuccess();
    }
  };

  return (
    <div className="h-full bg-ec-cream flex items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border border-black/[0.06] shadow-sm rounded-sm p-8 sm:p-10 w-full max-w-sm"
      >
        <div className="mb-8 text-center">
          <span className="font-ui text-[10px] tracking-[0.4em] text-ec-gold uppercase block mb-3">Panel Administrativo</span>
          <h1 className="font-heading text-3xl text-ec-dark font-light">Esteticar</h1>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <input
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setError(""); }}
            placeholder="Correo"
            autoFocus
            required
            className="w-full px-4 py-3 border border-black/[0.1] rounded-sm font-body bg-ec-cream focus:border-ec-gold focus:outline-none"
            style={{ fontSize: '16px' }}
          />
          <div className="relative">
            <input
              type={showPwd ? "text" : "password"}
              value={pwd}
              onChange={(e) => { setPwd(e.target.value); setError(""); }}
              placeholder="Contraseña"
              autoFocus
              required
              className="w-full px-4 py-3 pr-12 border border-black/[0.1] rounded-sm font-body bg-ec-cream focus:border-ec-gold focus:outline-none"
              style={{ fontSize: '16px' }}
            />
            <button
              type="button"
              onClick={() => setShowPwd(v => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-ec-text-muted hover:text-ec-dark transition-colors"
              tabIndex={-1}
            >
              {showPwd ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                  <line x1="1" y1="1" x2="23" y2="23"/>
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
              )}
            </button>
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 accent-ec-gold rounded"
            />
            <span className="font-body text-xs text-ec-text-muted">Mantener sesión iniciada</span>
          </label>
          {error && (
            <p className="text-red-500 text-xs font-body text-center">{error}</p>
          )}
          <button type="submit" disabled={loading} className="btn-gold w-full py-3 rounded-sm text-[11px] disabled:opacity-60">
            {loading ? "ENTRANDO..." : "ENTRAR"}
          </button>
        </form>
      </motion.div>
    </div>
  );
}

// Lo del día a día arriba; lo demás en "Más".
const TABS = [
  { id: "agenda", label: "Agenda", icon: "calendar" },
  { id: "appointments", label: "Citas", icon: "users" },
  { id: "conversations", label: "Chats", icon: "chat" },
  { id: "clients", label: "Clientes", icon: "clients" },
  { id: "analytics", label: "Ventas y visitas", icon: "analytics" },
  { id: "finanzas", label: "Finanzas", icon: "finanzas" },
  { id: "stats", label: "Resumen", icon: "dashboard", more: true },
  { id: "leads", label: "Prospectos", icon: "leads", more: true },
  { id: "blocks", label: "Bloquear días", icon: "block", more: true },
  { id: "calendar", label: "Calendario anterior", icon: "calendar", more: true },
  { id: "aliados", label: "Aliados", icon: "aliados", more: true },
  { id: "birthdays", label: "Cumpleaños", icon: "birthday", more: true },
  { id: "cancellations", label: "Cancelaciones", icon: "cancel", more: true },
  { id: "costs", label: "Costos API", icon: "costs", more: true },
  { id: "config", label: "Configuración", icon: "config", more: true },
];

const TabIcon = ({ type, size = 20 }) => {
  const icons = {
    dashboard: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <rect x="3" y="3" width="7" height="9" /><rect x="14" y="3" width="7" height="5" /><rect x="14" y="12" width="7" height="9" /><rect x="3" y="16" width="7" height="5" />
      </svg>
    ),
    users: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
    calendar: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
    finanzas: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
      </svg>
    ),
    aliados: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
      </svg>
    ),
    clients: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
        <line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/>
      </svg>
    ),
    leads: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>
      </svg>
    ),
    chat: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
    ),
    cancel: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
      </svg>
    ),
    costs: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
      </svg>
    ),
    block: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
      </svg>
    ),
    config: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
      </svg>
    ),
    analytics: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
      </svg>
    ),
    birthday: (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
        <path d="M12 3 C12 3 11 1.5 12 1 C13 0.5 13 2 13 2"/>
      </svg>
    ),
  };
  return icons[type] || null;
};

export default function AdminDashboard({ onClose }) {
  const convParam = new URLSearchParams(window.location.search).get("conv");
  const [activeTab, setActiveTab] = useState(convParam ? "conversations" : "agenda");
  const [authed, setAuthed] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [openNewAppt, setOpenNewAppt] = useState(false);
  const [cancellationCount, setCancellationCount] = useState(0);
  const [initialPhone] = useState(convParam);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setAuthed(!!data.session);
      setAuthLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthed(!!session);
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    onClose();
  };

  const navigateTo = (tab, newAppt = false) => {
    setActiveTab(tab);
    if (tab === "calendar" && newAppt) {
      setOpenNewAppt(true);
    } else {
      setOpenNewAppt(false);
    }
  };

  if (authLoading) return (
    <div className="h-full bg-ec-cream flex items-center justify-center">
      <div className="w-6 h-6 border-2 border-ec-gold border-t-transparent rounded-full animate-spin" />
    </div>
  );
  if (!authed) return <AdminLogin onSuccess={() => setAuthed(true)} />;

  const shortNavLabel = {
    stats: "Panel", appointments: "Citas", clients: "Clientes",
    leads: "Pipeline", calendar: "Agenda", finanzas: "Finanzas", aliados: "Aliados",
    conversations: "Chats", birthdays: "Cumple.", cancellations: "Cancel.", costs: "API", analytics: "Web", blocks: "Bloqueos", config: "Config.",
  };

  return (
    <div className="h-full bg-ec-cream flex flex-col lg:flex-row">

      {/* ── SIDEBAR (desktop only) ── */}
      <div className="hidden lg:flex relative z-20 w-72 xl:w-80 border-r border-black/[0.06] bg-white h-full flex-col p-8 shadow-[4px_0_30px_rgba(0,0,0,0.03)] flex-shrink-0">
        <div className="mb-10 flex flex-col items-center gap-4">
          <div className="cursor-pointer hover:scale-105 transition-transform" onClick={onClose}>
            <img src={BRAND.logo} alt="Logo" className="h-12 object-contain" />
          </div>
          <div className="text-center">
            <h1 className="font-heading text-[17px] font-bold text-ec-dark">Panel del taller</h1>
            <a href="/hoy" className="mt-2 inline-flex h-9 items-center rounded-full bg-[#141210] px-4 font-body text-[13px] font-semibold text-white">Abrir “Hoy” (celular)</a>
          </div>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto">
          {TABS.map((tab, i) => {
            const isActive = activeTab === tab.id;
            return (
              <React.Fragment key={tab.id}>
              {tab.more && !TABS[i - 1]?.more && <p className="px-5 pb-1 pt-5 font-body text-[12px] font-semibold text-ec-text-muted">Más</p>}
              <button
                onClick={() => setActiveTab(tab.id)}
                className={`relative w-full flex items-center gap-3.5 px-5 ${tab.more ? "py-2.5" : "py-3.5"} transition-all duration-300 overflow-hidden rounded-xl ${isActive
                  ? "bg-[#141210] text-white"
                  : "text-ec-text-muted hover:bg-ec-cream hover:text-ec-dark"
                  }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="activeTab"
                    className="absolute inset-0 bg-[#141210] rounded-xl"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
                  />
                )}
                <span className="relative z-10"><TabIcon type={tab.icon} size={18} /></span>
                <span className={`relative z-10 font-body ${tab.more ? "text-[14px]" : "text-[15px] font-semibold"}`}>{tab.label}</span>
                {tab.id === "cancellations" && cancellationCount > 0 && (
                  <span className={`relative z-10 ml-auto flex-shrink-0 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center ${isActive ? "bg-white text-ec-gold" : "bg-red-500 text-white"}`}>
                    {cancellationCount}
                  </span>
                )}
              </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="mt-auto pt-6 border-t border-black/[0.06] flex flex-col gap-1">
          <button
            onClick={onClose}
            className="w-full flex items-center gap-3 px-5 py-3 text-ec-text-muted hover:text-ec-dark hover:bg-ec-cream transition-all font-body text-[14px] rounded-xl"
          >
            ← Volver al sitio
          </button>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-5 py-3 text-red-400/60 hover:text-red-500 hover:bg-red-50 transition-all font-body text-[14px] rounded-xl"
          >
            ✕ Cerrar sesión
          </button>
        </div>
      </div>

      {/* ── COLUMNA DERECHA: header móvil + contenido + nav móvil ── */}
      {/* En desktop es flex-1 (el sidebar ocupa el lateral). En móvil es toda la pantalla. */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">

        {/* Mobile header — in-flow, nunca fixed ni sticky */}
        <div className="lg:hidden flex-shrink-0 bg-white border-b border-black/[0.06] px-4 py-3 flex items-center justify-between shadow-sm">
          <img src={BRAND.logo} alt="Logo" className="h-8 object-contain" />
          <div className="flex items-center gap-3">
            <span className="font-ui text-[10px] tracking-[0.3em] text-ec-gold uppercase">
              {TABS.find(t => t.id === activeTab)?.label}
            </span>
            <button
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center text-ec-text-muted hover:text-red-500 transition-colors text-lg"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Contenido */}
        {activeTab === "conversations" ? (
          <main className="flex-1 min-h-0 overflow-hidden flex flex-col">
            <AdminConversations initialPhone={initialPhone} />
          </main>
        ) : (
          <main className="flex-1 min-h-0 overflow-y-auto touch-pan-y">
            <div className="p-4 sm:p-6 lg:p-10 xl:p-16">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -16 }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                >
                  <div className="max-w-6xl mx-auto">
                    {activeTab === "stats" && <AdminStats onNavigate={(tab) => navigateTo(tab, tab === "calendar")} onNewAppointment={() => navigateTo("calendar", true)} />}
                    {activeTab === "agenda" && <AdminAgenda />}
                    {activeTab === "appointments" && <AdminAppointments />}
                    {activeTab === "clients" && <AdminClients />}
                    {activeTab === "leads" && <AdminLeads />}
                    {activeTab === "calendar" && <CalendarSection isAdmin={true} openNewOnMount={openNewAppt} />}
                    {activeTab === "finanzas" && <AdminFinanzas />}
                    {activeTab === "aliados" && (
                      <Suspense fallback={<div className="h-40 rounded-2xl bg-black/[0.04] animate-pulse" />}>
                        <AliadosAdmin />
                      </Suspense>
                    )}
                    {activeTab === "birthdays" && <AdminBirthdays />}
                    {activeTab === "cancellations" && <AdminCancellations onCountChange={setCancellationCount} />}
                    {activeTab === "costs" && <AdminCosts />}
                    {activeTab === "analytics" && <AdminAnalytics />}
                    {activeTab === "blocks" && <AdminBlocks />}
                    {activeTab === "config" && <AdminConfig />}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </main>
        )}

        {/* Mobile bottom nav — in-flow al fondo del flex-col, nunca fixed */}
        <div
          className="lg:hidden flex-shrink-0 bg-white border-t border-black/[0.06] shadow-[0_-2px_12px_rgba(0,0,0,0.06)]"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div className="flex overflow-x-auto" style={{ height: "60px", scrollbarWidth: "none", msOverflowStyle: "none" }}>
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex-shrink-0 flex flex-col items-center justify-center gap-1 transition-all duration-200 ${isActive ? "text-ec-dark" : "text-[#8696A0]"}`}
                  style={{ minWidth: "60px", paddingInline: "6px" }}
                >
                  <div className="relative">
                    <TabIcon type={tab.icon} size={isActive ? 21 : 19} />
                    {tab.id === "cancellations" && cancellationCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-red-500 rounded-full text-[8px] text-white font-bold flex items-center justify-center">
                        {cancellationCount > 9 ? "9+" : cancellationCount}
                      </span>
                    )}
                  </div>
                  <span className={`text-[11px] leading-none font-body ${isActive ? "font-bold text-ec-dark" : "text-[#8696A0]"}`}>
                    {shortNavLabel[tab.id] || tab.label}
                  </span>
                  {isActive && (
                    <motion.div
                      layoutId="bottomNav"
                      className="absolute top-0 inset-x-0 h-[2px] bg-ec-gold rounded-b-sm"
                      transition={{ type: "spring", bounce: 0.3, duration: 0.4 }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

      </div>{/* fin columna derecha */}
    </div>
  );
}