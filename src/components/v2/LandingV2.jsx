import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigationType } from "react-router-dom";
import { createClient } from "@supabase/supabase-js";
import { BRAND, SERVICES } from "../../lib/constants";
import { track } from "../../lib/track";
import BookingPanel from "../BookingPanel";
import PaymentLogos from "./PaymentLogos";
import HowTo from "./HowTo";
import { I, press, btnDark, btnGold, BeforeAfter, H2, fmt, CERAMIC_PROMO, WebPerks, ServiceThumb, useNextSlot, LiveDot, srcSetOf, DirectionsButton } from "./shared";

const _supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

// ─── Prueba social ────────────────────────────────────────────────
// Llenar SOLO con los datos reales del perfil de Google. En null no se muestran cifras.
const GOOGLE_RATING = null;        // ej: 4.9
const GOOGLE_REVIEW_COUNT = null;  // ej: 182
const GOOGLE_REVIEWS_URL = "https://www.google.com/maps/search/?api=1&query=Esteticar+Manizales";

// ─── Promoción web del recubrimiento cerámico ──────────────────────

// Cada mensaje que sale de la web lleva el código de la visita ("Ref. web XXXXX") para atribuir la venta.
const MAPS_URL = "https://www.google.com/maps/search/?api=1&query=Esteticar+Manizales+Carrera+27+%2348-26";
const WAZE_URL = "https://waze.com/ul?q=Carrera%2027%20%2348-26%20Manizales%20Caldas&navigate=yes";
const POPULAR = ["tratamiento-3en1-maquina", "lavada-esencial-carro", "lavada-esencial-moto"];

// Validadores de la portada: íconos con volumen (degradado, brillo y sombra), mismo estilo de "Así de fácil reservas"
const PerkDefs = () => (
  <svg width="0" height="0" className="absolute" aria-hidden="true">
    <defs>
      <linearGradient id="pk-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F7D35A" /><stop offset=".55" stopColor="#D4A017" /><stop offset="1" stopColor="#B58508" /></linearGradient>
      <linearGradient id="pk-ink" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4a433b" /><stop offset=".5" stopColor="#1f1b17" /><stop offset="1" stopColor="#141210" /></linearGradient>
      <linearGradient id="pk-shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".6" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
    </defs>
  </svg>
);
const BADGE_ICONS = {
  key: <>
    <path d="M3 22.5v-4.2q0-2.2 2.2-2.8l3.4-1 3.6-3.6q1.1-1.1 2.7-1.1h6.6q1.6 0 2.7 1.1l3.6 3.6q2.2.6 2.2 2.8v4.2q0 1.5-1.5 1.5H4.5Q3 24 3 22.5Z" fill="url(#pk-ink)" />
    <path d="M11.8 15l2.5-2.5q.6-.6 1.5-.6h2v3.1Zm8-3.1h2.1q.9 0 1.5.6l2.5 2.5h-6.1Z" fill="#E8EEF2" />
    <path d="M6 17.6q10-1.4 20-.6" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="1.2" strokeLinecap="round" />
    <rect x="25.6" y="17.2" width="2.6" height="1.7" rx=".6" fill="#F7D35A" />
    <circle cx="9.5" cy="24" r="3.3" fill="#0c0a09" /><circle cx="9.5" cy="24" r="1.4" fill="#cfc8bc" />
    <circle cx="22.5" cy="24" r="3.3" fill="#0c0a09" /><circle cx="22.5" cy="24" r="1.4" fill="#cfc8bc" />
    <path d="M16 9.6s-3.6-3.1-3.6-5.9a3.6 3.6 0 0 1 7.2 0c0 2.8-3.6 5.9-3.6 5.9Z" fill="url(#pk-gold)" />
    <circle cx="16" cy="3.7" r="1.4" fill="#fff" />
  </>,
  shield: <>
    <path d="M16 2.5 27 6.8v7.8c0 7-4.7 11.9-11 14.2C9.7 26.5 5 21.6 5 14.6V6.8Z" fill="url(#pk-gold)" />
    <path d="M16 2.5 27 6.8v4.4C22 9.6 10 9.6 5 11.2V6.8Z" fill="url(#pk-shine)" opacity=".7" />
    <path d="m11.2 15.6 3.4 3.4 6.4-6.7" fill="none" stroke="#141210" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </>,
  live: <>
    <rect x="8.5" y="2.5" width="15" height="27" rx="4" fill="url(#pk-ink)" />
    <rect x="10.5" y="6" width="11" height="19" rx="2" fill="#fff" />
    <path d="M12.6 21.5c2-1 2.2-4.6 4.6-5.2 1.6-.4 2.2-1.6 2.4-3" fill="none" stroke="#D9C79E" strokeWidth="1.3" strokeDasharray="1.6 1.6" strokeLinecap="round" />
    <circle cx="19.6" cy="11.6" r="3.2" fill="#14804a" opacity=".2" /><circle cx="19.6" cy="11.6" r="1.7" fill="#14804a" />
    <circle cx="12.8" cy="21.6" r="1.6" fill="url(#pk-gold)" />
    <rect x="9" y="3" width="14" height="8" rx="3.5" fill="url(#pk-shine)" opacity=".25" />
  </>,
};
const HERO_PERKS = [
  ["key", "Recogida gratis", "y entrega en Manizales"],
  ["shield", "Garantía escrita", "hasta $5.000.000"],
  ["live", "Míralo en vivo", "desde tu celular"],
];
function Badge({ icon }) {
  return (
    <span className="grid h-[58px] w-[58px] shrink-0 place-items-center rounded-[18px] bg-gradient-to-b from-[#FFF9EA] to-[#F3E2B8] shadow-[inset_0_1px_0_#fff,0_10px_22px_-12px_rgba(107,74,8,0.55)] ring-1 ring-[#D4A017]/25">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">{BADGE_ICONS[icon]}</svg>
    </span>
  );
}

const ANNOUNCEMENTS = [
  "Beneficios exclusivos reservando por esta página",
  "Reservando aquí: recogida y entrega gratis en Manizales",
  `Recubrimiento cerámico a mitad de precio: desde ${fmt(CERAMIC_PROMO.now)}`,
  "Separa tu cupo con solo el 10 %",
];

const FAQS = [
  ["¿Cómo separo mi cupo?", "Eliges servicio, día y hora, y transfieres el 10 % por Nequi o Bre-B. Subes el comprobante y listo. El resto lo pagas al recibir tu vehículo."],
  ["¿Cómo funciona la tarjeta de fidelidad?", "Cada servicio que reservas aquí suma un sello. Con 10, tu siguiente Lavada Esencial es gratis. Sin registrarte."],
  ["¿Cuánto se demora el Tratamiento 3 en 1?", "Entre 4 y 6 horas. Te lo entregamos el mismo día."],
  ["¿Cuánto dura el porcelanizado?", "Entre 6 y 12 meses, según el uso."],
];

// ─── Página ───────────────────────────────────────────────────────
export default function LandingV2() {
  // Al volver con "atrás" desde un servicio: la lista queda como estaba (vehículo, lista completa y altura)
  const navType = useNavigationType();
  const [back] = useState(() => {
    if (navType !== "POP") return null;
    try { return JSON.parse(sessionStorage.getItem("ec_back")) || null; } catch { return null; }
  });
  const [cart, setCart] = useState([]);
  const [vehicle, setVehicle] = useState(back?.vehicle || "car"); // car | truck | moto
  const [bookingOpen, setBookingOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [annIdx, setAnnIdx] = useState(0);
  const [toast, setToast] = useState(null);
  const [showAll, setShowAll] = useState(!!back?.showAll);
  const nextSlot = useNextSlot(2);

  useEffect(() => {
    const key = "ev_sid";
    let sid = sessionStorage.getItem(key);
    if (!sid) { sid = `w_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`; sessionStorage.setItem(key, sid); }
    _supabase.from("page_views").insert({ session_id: sid, referrer: document.referrer || "direct" }).then(() => {});
  }, []);

  useEffect(() => {
    const t = setInterval(() => setAnnIdx((i) => (i + 1) % ANNOUNCEMENTS.length), 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Al llegar con #precios (desde la página de un servicio), bajar a esa sección
  useEffect(() => {
    const h = window.location.hash;
    if (!h && back?.y) {
      const t = setTimeout(() => window.scrollTo(0, back.y), 60);
      return () => clearTimeout(t);
    }
    if (!h) return;
    const t = setTimeout(() => document.querySelector(h)?.scrollIntoView(), 80);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const rememberSpot = () => {
    try { sessionStorage.setItem("ec_back", JSON.stringify({ y: window.scrollY, vehicle, showAll })); } catch { /* modo privado */ }
  };

  const isTruck = vehicle === "truck";
  const priceFor = (s) => (isTruck && s.truckSurcharge ? s.price + s.truckSurcharge : s.price);
  const catalog = useMemo(
    () => SERVICES.filter((s) => s.category === (vehicle === "moto" ? "moto" : "car"))
      .sort((a, b) => Number(b.id.startsWith("recubrimiento-ceramico")) - Number(a.id.startsWith("recubrimiento-ceramico"))),
    [vehicle]
  );
  const fromPrice = Math.min(...catalog.filter((s) => !s.cotizacion && s.price > 0).map(priceFor));
  const total = cart.reduce((sum, s) => sum + s.price, 0);
  const inCart = (id) => cart.some((s) => s.id === id);
  const isCeramic = (s) => s.id.startsWith("recubrimiento-ceramico");

  const quoteCeramic = () => {
    const c = SERVICES.find((s) => s.id === (vehicle === "moto" ? "recubrimiento-ceramico-moto" : "recubrimiento-ceramico"));
    if (c) add(c, { open: true });
  };

  const add = (service, { open = false } = {}) => {
    // Lo que va con cotización también se reserva aquí: el cerámico al precio de la promo, lo demás con precio por confirmar
    const price = service.cotizacion ? (isCeramic(service) && service.webPrice ? service.webPrice : 0) : priceFor(service);
    if (!inCart(service.id)) track("AddToCart", { content_name: service.name, value: price, content_ids: [service.id] });
    setCart((prev) => (prev.some((s) => s.id === service.id) ? prev : [...prev, { ...service, price, priceDisplay: service.cotizacion ? (price ? `Desde ${fmt(price)}` : "Precio por confirmar") : fmt(price) }]));
    setToast(`${service.name} agregado`);
    if (open) {
      const items = inCart(service.id) ? cart.length : cart.length + 1;
      const value = inCart(service.id) ? total : total + price;
      track("InitiateCheckout", { num_items: items, value, content_ids: [...new Set([...cart.map((s) => s.id), service.id])] });
      setBookingOpen(true);
    }
  };
  const remove = (id) => setCart((prev) => prev.filter((s) => s.id !== id));

  const openBooking = () => {
    if (cart.length === 0) {
      document.getElementById("precios")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    track("InitiateCheckout", { num_items: cart.length, value: total, content_ids: cart.map((s) => s.id) });
    setBookingOpen(true);
  };

  const changeVehicle = (v) => { setVehicle(v); setCart([]); };

  const navLinks = [["Precios", "#precios"], ["Cerámico −50 %", "#ceramico"], ["Resultados", "#resultados"], ["Garantía", "#garantia"], ["Ubicación", "#ubicacion"]];

  return (
    <div className="min-h-screen bg-white font-body text-[#2b2723] antialiased">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:font-semibold">
        Saltar al contenido
      </a>

      {/* Barra de anuncios */}
      <div className="bg-[#141210] text-[#efe9df]">
        <p key={annIdx} className="mx-auto max-w-7xl px-4 py-2.5 text-center text-[13px] font-medium animate-fade-in">
          {ANNOUNCEMENTS[annIdx]}
        </p>
      </div>

      {/* Encabezado */}
      <header className="sticky top-0 z-40 border-b border-[#141210]/[0.07] bg-white/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#" aria-label="Esteticar, inicio" className="flex items-center">
            <img src="/logo-hero.webp" alt="Esteticar" className="h-10 w-auto sm:h-9" />
          </a>
          <nav className="hidden items-center gap-7 lg:flex" aria-label="Principal">
            {navLinks.map(([l, h]) => (
              <a key={h} href={h} className="text-[15px] font-medium text-[#4a443d] transition-colors hover:text-[#141210]">{l}</a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button onClick={openBooking} className={`relative h-11 px-5 text-[14px] ${btnDark}`}>
              Reservar
              {cart.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#D4A017] px-1 text-[11px] font-bold tabular-nums text-[#141210]">{cart.length}</span>
              )}
            </button>
            <button onClick={() => setMenuOpen((o) => !o)} aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"} aria-expanded={menuOpen}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full lg:hidden ${press}`}>
              {menuOpen ? <I.close /> : <I.menu />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-[#141210]/[0.07] bg-white px-4 py-2 lg:hidden" aria-label="Menú móvil">
            {navLinks.map(([l, h]) => (
              <a key={h} href={h} onClick={() => setMenuOpen(false)} className="block py-3 text-[17px] font-semibold text-[#141210]">{l}</a>
            ))}
          </nav>
        )}
      </header>

      <main id="contenido">
        {/* Hero */}
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-12 pt-8 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pb-16 lg:pt-14">
          <div className="order-2 lg:order-1">
            <p className="text-[14px] font-semibold text-[#8a650a]">Detailing en Manizales</p>
            <h1 className="mt-4 font-heading text-[40px] font-extrabold leading-[1.02] tracking-[-0.035em] text-[#141210] [text-wrap:balance] sm:text-[56px] lg:text-[62px]">
              Tu vehículo, como el día que lo estrenaste.
            </h1>
            <p className="mt-5 max-w-[34rem] text-[18px] leading-relaxed text-[#5a534b] [text-wrap:pretty]">
              Lavado, pintura, cerámico e interiores. Reservas en 1 minuto y vamos por él.
            </p>
            <PerkDefs />
            <ul className="mt-8 grid max-w-[36rem] grid-cols-3 divide-x divide-[#141210]/[0.07] rounded-[24px] bg-white py-5 ring-1 ring-[#141210]/[0.06] shadow-[0_18px_40px_-28px_rgba(90,60,10,0.45)]">
              {HERO_PERKS.map(([icon, title, detail]) => (
                <li key={title} className="flex flex-col items-center gap-3 px-1.5 text-center sm:px-3">
                  <Badge icon={icon} />
                  <p className="text-[12.5px] leading-snug text-[#6b635a] sm:text-[14px]">
                    <strong className="block text-[13px] font-semibold text-[#141210] sm:text-[15px]">{title}</strong>{detail}
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <a href="#precios" className={`h-14 px-7 text-[16px] ${btnDark}`}>
                Reservar ahora <I.arrow />
              </a>
              <p className="text-[14px] text-[#6b635a] sm:ml-2">Separas con el 10 %.</p>
            </div>
            {nextSlot && (
              <p className="mt-4 flex items-center gap-2 text-[15px] font-semibold text-[#14804a]"><LiveDot /> Próximo cupo: {nextSlot}</p>
            )}
            {GOOGLE_RATING && GOOGLE_REVIEW_COUNT && (
              <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 text-[15px]">
                <span className="flex text-[#E0A800]">{[0, 1, 2, 3, 4].map((i) => <I.star key={i} />)}</span>
                <strong className="tabular-nums">{GOOGLE_RATING.toLocaleString("es-CO")}</strong>
                <span className="text-[#6b635a]">· {GOOGLE_REVIEW_COUNT} reseñas en Google</span>
              </a>
            )}
          </div>
          {/* Taller de detailing real: moto y carro en proceso, con productos y microfibra. Foto: Rodrigo Rodrigues (WOLF ART), Unsplash */}
          <figure className="relative order-1 overflow-hidden rounded-[22px] bg-[#1a1714] shadow-[0_30px_70px_-30px_rgba(20,14,6,0.65)] lg:order-2">
            <img src="/hero-taller-moto.webp" srcSet={srcSetOf("/hero-taller-moto.webp")} sizes="(min-width: 1024px) 50vw, 100vw"
              alt="Moto Triumph negra y camioneta negra en un taller de detailing, con productos y paño de microfibra" width="1400" height="1167"
              fetchPriority="high" decoding="async" className="aspect-[4/3] w-full object-cover object-[50%_25%] lg:aspect-[6/5] lg:object-[50%_55%]" />
          </figure>
        </section>

        {/* Así de fácil reservas: justo después de la portada */}
        <HowTo />

        {/* Beneficios exclusivos de la web: grande y visible */}
        <WebPerks cta="Elegir mi servicio" onCta={() => document.getElementById("precios")?.scrollIntoView({ behavior: "smooth" })} />

        {/* Promoción cerámico */}
        <section id="ceramico" className="scroll-mt-20 mx-auto max-w-7xl px-4 pt-14 sm:px-6 lg:pt-20">
          <div className="grid grid-cols-1 overflow-hidden rounded-[24px] bg-[#141210] text-white lg:grid-cols-[1.1fr_1fr]">
            <div className="relative min-h-[280px] lg:min-h-[460px]">
              <img src="/despues-1.webp" srcSet={srcSetOf("/despues-1.webp")} sizes="(min-width: 1024px) 55vw, 100vw" decoding="async" alt="BMW X7 con recubrimiento cerámico en el taller de Esteticar" loading="lazy"
                className="loaded absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[#141210]/30 lg:to-[#141210]" />
              <span className="absolute left-4 top-4 rounded-[4px] bg-[#D4A017] px-2.5 py-1.5 text-[13px] font-bold text-[#141210]">−50 % solo en la web</span>
            </div>
            <div className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:py-14 lg:pl-4 lg:pr-14">
              <H2 light>Recubrimiento cerámico a mitad de precio</H2>
              <p className="mt-4 max-w-md text-[17px] leading-relaxed text-white/75 [text-wrap:pretty]">
                Hasta 5 años de protección y brillo de concesionario.
              </p>
              <div className="mt-8">
                <p className="text-[15px] text-white/60">
                  Antes desde <span className="tabular-nums line-through decoration-[#D4A017]/80">{fmt(CERAMIC_PROMO.before)}</span>
                </p>
                <p className="mt-1 font-heading text-[38px] font-extrabold leading-none tracking-[-0.03em] tabular-nums min-[380px]:text-[44px] sm:text-[52px]">
                  <span className="mr-2 align-middle text-[17px] font-semibold tracking-normal text-white/70">Desde</span>{fmt(CERAMIC_PROMO.now)}
                </p>
                <p className="mt-3 max-w-md text-[13px] leading-relaxed text-white/55">
                  El valor final depende del vehículo. Solo reservando en la web.
                </p>
              </div>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:self-start">
                <button onClick={quoteCeramic} className={`h-14 w-full px-5 text-[15px] sm:w-auto sm:px-7 sm:text-[16px] ${btnGold}`}>
                  Reservar con descuento <I.arrow />
                </button>
                <Link to={vehicle === "moto" ? "/servicios/recubrimiento-ceramico-moto" : "/servicios/recubrimiento-ceramico"}
                  className={`inline-flex h-14 items-center justify-center gap-1.5 rounded-full px-6 text-[16px] font-semibold text-white ring-1 ring-white/25 hover:ring-white/60 ${press}`}>
                  Ver detalles <I.chevron />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Lo más pedido: composición asimétrica */}
        <section id="precios" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          {/* Catálogo completo */}          <div>
            <div className="flex flex-col gap-5 border-b border-[#141210]/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <H2>Servicios y precios</H2>
                <p className="mt-3 text-[15px] text-[#5a534b]">Agrega uno o varios. Camioneta: +$10.000.</p>
              </div>
              <div role="tablist" aria-label="Tipo de vehículo" className="inline-flex self-start rounded-full bg-[#E6E1D7] p-1">
                {[["car", "Carro"], ["truck", "Camioneta"], ["moto", "Moto"]].map(([id, label]) => (
                  <button key={id} role="tab" aria-selected={vehicle === id} onClick={() => changeVehicle(id)}
                    className={`h-10 rounded-full px-4 text-[14px] font-semibold transition-colors ${vehicle === id ? "bg-white text-[#141210] shadow-[0_1px_3px_rgba(60,40,10,0.15)]" : "text-[#5a534b] hover:text-[#141210]"}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <ul className="divide-y divide-[#141210]/[0.08]">
              {(showAll ? catalog : catalog.slice(0, 5)).map((s) => {
                const added = inCart(s.id);
                const ceramic = isCeramic(s);
                return (
                  <li key={s.id} className="flex items-center gap-3 py-5 sm:gap-4">
                    <Link to={`/servicios/${s.id}`} onClick={rememberSpot} className="group flex min-w-0 flex-1 items-start gap-3 rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A7009] sm:gap-4">
                      <ServiceThumb s={s} w={200} className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-[12px] sm:h-20 sm:w-20" />
                      <div className="min-w-0 flex-1">
                        {(POPULAR.includes(s.id) || ceramic) && (
                          <div className="mb-1 flex flex-wrap gap-1.5">
                            {ceramic && <span className="inline-block whitespace-nowrap rounded-[4px] bg-[#D4A017] px-1.5 py-0.5 text-[12px] font-bold leading-tight text-[#141210]">−50 % web</span>}
                            {POPULAR.includes(s.id) && <span className="inline-block whitespace-nowrap py-0.5 text-[12px] font-semibold leading-tight text-[#8a650a]">Más pedido</span>}
                          </div>
                        )}
                        <p className="text-[16px] font-semibold leading-snug text-[#141210] group-hover:underline group-hover:decoration-[#D4A017] group-hover:underline-offset-4">{s.name}</p>
                        <p className="mt-1 line-clamp-1 max-w-2xl text-[14px] leading-relaxed text-[#5a534b] sm:line-clamp-2">{s.description}</p>
                        <p className="mt-1.5 inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold text-[#8a650a]">
                          <span className="font-normal text-[#857d73]">{s.time} ·</span> Ver detalles <I.chevron width="14" height="14" className="transition-transform group-hover:translate-x-0.5" />
                        </p>
                      </div>
                    </Link>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      {ceramic ? (
                        <p className="text-right leading-tight">
                          <span className="block text-[12px] text-[#857d73] line-through tabular-nums">{fmt(CERAMIC_PROMO.before)}</span>
                          <span className="text-[16px] font-bold tabular-nums text-[#141210]">Desde {fmt(CERAMIC_PROMO.now)}</span>
                        </p>
                      ) : (
                        <p className="text-[16px] font-bold tabular-nums text-[#141210]">{s.cotizacion ? "A cotizar" : fmt(priceFor(s))}</p>
                      )}
                      <button onClick={() => (added ? remove(s.id) : add(s))}
                        aria-label={added ? `Quitar ${s.name}` : s.cotizacion ? `Cotizar ${s.name}` : `Agregar ${s.name}`}
                        className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold ${press} ${added
                          ? "bg-[#141210] text-white"
                          : "text-[#141210] ring-1 ring-[#141210]/20 hover:ring-[#141210]/50"}`}>
                        {added ? <><I.check /> Agregado</> : s.cotizacion ? "Cotizar" : <><I.plus /> Agregar</>}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {catalog.length > 5 && (
              <button onClick={() => setShowAll((v) => !v)}
                className={`mt-2 h-12 w-full rounded-full text-[15px] font-semibold text-[#141210] ring-1 ring-[#141210]/15 hover:ring-[#141210]/40 ${press}`}>
                {showAll ? "Ver menos" : `Ver los ${catalog.length} servicios`}
              </button>
            )}
          </div>
        </section>

        {/* Resultados: una grande y dos apiladas */}
        <section id="resultados" className="scroll-mt-20 border-t border-[#141210]/[0.08] bg-[#F7F5F0] py-14 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <H2>Mismo taller. Otro vehículo.</H2>
                <p className="mt-3 max-w-xl text-[17px] text-[#5a534b]">Fotos reales, sin filtros. Arrastra para ver el cambio.</p>
              </div>
              <a href={BRAND.instagramUrl} target="_blank" rel="noopener noreferrer"
                className={`inline-flex h-12 shrink-0 items-center gap-3 self-start whitespace-nowrap rounded-[16px] bg-white pl-2 pr-4 text-[15px] font-semibold text-[#141210] shadow-[0_10px_24px_-16px_rgba(60,40,10,0.5)] ring-1 ring-[#141210]/[0.08] hover:ring-[#141210]/25 sm:self-auto ${press}`}>
                <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-[10px] bg-[radial-gradient(circle_at_30%_107%,#fdf497_0%,#fdf497_5%,#fd5949_45%,#d6249f_60%,#285AEB_90%)]">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2"><rect x="3" y="3" width="18" height="18" rx="5.5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.4" cy="6.6" r="1.2" fill="#fff" stroke="none" /></svg>
                </span>
                Más trabajos en Instagram
              </a>
            </div>
            <div className="mt-10 grid gap-y-8 md:grid-cols-2 md:gap-x-5">
              {[
                ["/antes-2.webp", "/despues-2.webp", "Toyota Land Cruiser Prado", ""],
                ["/motos/sucia.webp", "/motos/limpia.webp", "Motocicleta", "Porcelanizado"],
              ].map(([b, a, car, service]) => (
                <figure key={car}>
                  <BeforeAfter before={b} after={a} alt={car} sizes="(min-width: 768px) 50vw, 100vw"
                    className="aspect-[4/3] rounded-[16px] shadow-[0_18px_44px_-28px_rgba(60,40,10,0.55)]" />
                  <figcaption className="mt-3 flex items-baseline justify-between gap-4 text-[14px] sm:text-[15px]">
                    <strong className="font-heading text-[16px] font-bold tracking-[-0.01em] text-[#141210] sm:text-[17px]">{car}</strong>
                    {service && <span className="text-right text-[#6b635a]">{service}</span>}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Garantía sobre foto real del taller */}
        <section id="garantia" className="relative scroll-mt-20 overflow-hidden text-white">
          <img src="https://images.unsplash.com/photo-1658244500543-47f32dc51dc2?w=1800&q=70&auto=format&fit=crop" alt="" aria-hidden="true" loading="lazy" className="loaded absolute inset-0 h-full w-full -scale-x-100 object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#141210]/90 via-[#141210]/75 to-[#141210]/40" />
          <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
            <div className="max-w-2xl">
              <H2 light>Si algo le pasa a tu vehículo con nosotros, respondemos hasta por $5.000.000.</H2>
              <dl className="mt-10 divide-y divide-white/15 border-y border-white/15">
                {[
                  ["Por escrito", "Todo el tiempo que tu vehículo esté con nosotros."],
                  ["Desde tu celular", "Ves en qué va y a qué hora te lo entregamos."],
                  ["Químicos profesionales", "Importados de EE. UU., seguros para tu pintura."],
                ].map(([t, d]) => (
                  <div key={t} className="grid gap-1 py-5 sm:grid-cols-[13rem_1fr] sm:gap-6">
                    <dt className="text-[17px] font-semibold">{t}</dt>
                    <dd className="text-[15px] leading-relaxed text-white/70">{d}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* Reseñas: al perfil real */}
        <section className="border-y border-[#141210]/[0.08] bg-[#F7F5F0]">
          <div className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 py-14 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-start gap-4 sm:items-center sm:gap-5">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white shadow-[0_0_0_1px_rgba(20,18,16,0.08),0_10px_24px_-14px_rgba(20,18,16,0.45)]">
                <svg width="28" height="28" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              </span>
              <div>
                {GOOGLE_RATING && <span className="flex text-[#E0A800]">{[0, 1, 2, 3, 4].map((i) => <I.star key={i} width="18" height="18" />)}</span>}
                <p className="max-w-2xl font-heading text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-[#141210] [text-wrap:balance] sm:text-[24px]">
                  {GOOGLE_RATING && GOOGLE_REVIEW_COUNT
                    ? `${GOOGLE_RATING.toLocaleString("es-CO")} de 5 en ${GOOGLE_REVIEW_COUNT} reseñas de Google`
                    : "¿Todavía lo estás pensando?"}
                </p>
                {!(GOOGLE_RATING && GOOGLE_REVIEW_COUNT) && <p className="mt-1 text-[15px] text-[#6b635a]">Mira qué dicen nuestros clientes.</p>}
              </div>
            </div>
            <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer"
              className={`h-12 shrink-0 whitespace-nowrap rounded-full border border-[#141210]/20 px-6 text-[15px] font-semibold text-[#141210] hover:border-[#141210]/60 inline-flex items-center gap-2 ${press}`}>
              Ver reseñas en Google <I.arrow />
            </a>
          </div>
        </section>

        {/* Preguntas frecuentes: todo visible, dos columnas */}
        <section id="preguntas" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <H2>Preguntas frecuentes</H2>
          <div className="mt-8 max-w-3xl divide-y divide-[#141210]/10 border-y border-[#141210]/10">
            {FAQS.map(([q, a]) => (
              <details key={q} className="group py-1">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[17px] font-semibold text-[#141210] [&::-webkit-details-marker]:hidden">
                  {q}
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#141210]/[0.06] transition-transform duration-200 group-open:rotate-45"><I.plus /></span>
                </summary>
                <p className="pb-5 pr-10 text-[15px] leading-relaxed text-[#5a534b] [text-wrap:pretty]">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Ubicación */}
        <section id="ubicacion" className="scroll-mt-20 border-t border-[#141210]/[0.08] bg-[#F7F5F0] py-14 lg:py-20">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <p className="text-[14px] font-semibold text-[#8a650a]">Te esperamos</p>
              <H2 className="mt-3"><span className="whitespace-nowrap">Carrera 27 #48-26,</span> Manizales</H2>
              <p className="mt-3 text-[16px] text-[#5a534b]">Cerca al Hospital Universitario de Caldas. O no vengas: pasamos por tu vehículo gratis.</p>
              <dl className="mt-8 space-y-5 text-[16px]">
                <div><dt className="font-semibold text-[#141210]">Horario</dt><dd className="mt-0.5 text-[#5a534b]">Lunes a viernes, 8:00 a.m. a 5:00 p.m. Sábados, 8:00 a.m. a 2:00 p.m.</dd></div>
                <div><dt className="font-semibold text-[#141210]">Formas de pago</dt>
                  <dd className="mt-3"><PaymentLogos /></dd>
                </div>
              </dl>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={WAZE_URL} target="_blank" rel="noopener noreferrer" className={`h-12 px-6 text-[15px] ${btnDark}`}>Abrir en Waze <I.arrow /></a>
                <a href={MAPS_URL} target="_blank" rel="noopener noreferrer"
                  className={`inline-flex h-12 items-center rounded-full px-6 text-[15px] font-semibold text-[#141210] ring-1 ring-[#141210]/20 hover:ring-[#141210]/50 ${press}`}>Google Maps</a>
              </div>
            </div>
            {/* Mapa de Google a tamaño normal (recortarlo fallaba en algunos celulares) y con tarjeta propia */}
            <div className="relative h-[380px] overflow-hidden rounded-[22px] ring-1 ring-[#141210]/10 lg:h-auto lg:min-h-[460px]">
              <iframe title="Mapa de Esteticar en Manizales" width="100%" height="100%" loading="lazy" referrerPolicy="no-referrer-when-downgrade"
                src="https://www.google.com/maps?q=Esteticar+Manizales,+Carrera+27+%2348-26,+Manizales,+Caldas&z=17&output=embed"
                className="absolute inset-0 h-full w-full border-0" />
              <div className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-[18px] bg-white/95 p-3 pl-4 shadow-[0_12px_30px_-12px_rgba(60,40,10,0.45)] backdrop-blur sm:inset-x-auto sm:left-4 sm:bottom-4 sm:max-w-[380px]">
                <div className="min-w-0 flex-1">
                  <p className="font-heading text-[16px] font-extrabold text-[#141210]">Esteticar</p>
                  <p className="truncate text-[13px] text-[#5a534b]">Cra. 27 #48-26, Manizales</p>
                </div>
                <a href={WAZE_URL} target="_blank" rel="noopener noreferrer" className={`h-11 shrink-0 px-4 text-[14px] ${btnGold}`}>Abrir en Waze</a>
              </div>
            </div>
          </div>
        </section>

        {/* Cierre */}
        <section className="bg-[#141210] px-4 pb-16 pt-20 text-white sm:px-6">
          <div className="mx-auto max-w-7xl">
            <h2 className="max-w-3xl font-heading text-[34px] font-extrabold leading-[1.04] tracking-[-0.03em] [text-wrap:balance] sm:text-[54px]">
              Agenda hoy y recíbelo impecable.
            </h2>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-white/70">
              Vamos por él gratis y separas con el 10 %.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <a href="#precios" className={`h-14 px-8 text-[16px] ${btnGold}`}>Reservar ahora <I.arrow /></a>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#141210] px-4 pb-36 text-[14px] text-white/55 sm:px-6 sm:pb-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 border-t border-white/10 pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Esteticar Manizales · {BRAND.address}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <a href={BRAND.instagramUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">Instagram</a>
            <a href={BRAND.facebookUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">Facebook</a>
            <a href="/portafolio" className="hover:text-white">Portafolio</a>
            <a href="/privacidad" className="hover:text-white">Privacidad</a>
          </div>
        </div>
      </footer>

      {/* Barra fija inferior en celular */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#141210]/[0.08] bg-white/95 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-md sm:hidden">
        {nextSlot && cart.length === 0 && <p className="mb-2 flex items-center justify-center gap-2 text-[13px] font-semibold text-[#14804a]"><LiveDot /> Próximo cupo: {nextSlot}</p>}
        <div className="flex gap-2">
          <DirectionsButton onPick={(app) => track("FindLocation", { app })} />
          <button onClick={openBooking} className={`h-[58px] min-w-0 flex-1 flex-col !gap-0 leading-tight shadow-[0_12px_26px_-12px_rgba(154,112,9,0.7)] ${btnGold}`}>
            <span className="text-[15px] font-bold tabular-nums min-[380px]:text-[16px]">Separa tu cupo con {fmt(Math.round((cart.length > 0 ? total : fromPrice) * 0.1))}</span>
            <span className="text-[12px] font-medium tabular-nums text-[#141210]/70">
              {cart.length > 0
                ? `${cart.length} ${cart.length === 1 ? "servicio" : "servicios"} · valor total ${fmt(total)}`
                : <>Desde {fmt(fromPrice)}<span className="hidden min-[400px]:inline"> · el resto al recibirlo</span></>}
            </span>
          </button>
        </div>
      </div>


      {toast && (
        <div role="status" className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full bg-[#141210] px-5 py-3 text-[14px] font-semibold text-white shadow-[0_10px_30px_rgba(20,18,16,0.3)] animate-fade-in">
          <I.check className="mr-1.5 inline text-[#D4A017]" />{toast}
        </div>
      )}

      <BookingPanel
        isOpen={bookingOpen}
        onClose={() => setBookingOpen(false)}
        services={cart}
        onRemoveService={remove}
        vehicleType={vehicle}
      />
    </div>
  );
}
