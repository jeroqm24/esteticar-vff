import React, { useState, useEffect, useMemo } from "react";
import { createClient } from "@supabase/supabase-js";
import { BRAND, SERVICES } from "../../lib/constants";
import { track, refSuffix } from "../../lib/track";
import BookingPanel from "../BookingPanel";
import BotFloatButton from "../BotFloatButton";

const _supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

// ─── Prueba social ────────────────────────────────────────────────
// Llenar SOLO con los datos reales del perfil de Google. En null no se muestran cifras.
const GOOGLE_RATING = null;        // ej: 4.9
const GOOGLE_REVIEW_COUNT = null;  // ej: 182
const GOOGLE_REVIEWS_URL = "https://www.google.com/maps/search/?api=1&query=Esteticar+Manizales";

// ─── Promoción web del recubrimiento cerámico ──────────────────────
const CERAMIC_PROMO = { now: 1400000, before: 2800000 };

const PAYMENTS = ["Nequi", "Daviplata", "Bre-B", "Tarjeta débito y crédito", "Efectivo"];

// Cada mensaje que sale de la web lleva el código de la visita ("Ref. web XXXXX") para atribuir la venta.
const WA = (text) => `https://wa.me/573156071041?text=${encodeURIComponent(text + refSuffix())}`;
const pixelContact = (label = "WhatsApp") => track("Contact", { content_name: typeof label === "string" ? label : "WhatsApp" });
const MAPS_URL = "https://www.google.com/maps/search/?api=1&query=Carrera+27+%2348-26+Manizales";
const WAZE_URL = "https://waze.com/ul?q=Carrera%2027%20%2348-26%20Manizales";
const fmt = (n) => `$${n.toLocaleString("es-CO")}`;

const ANNOUNCEMENTS = [
  `Recubrimiento cerámico a mitad de precio reservando por la web: desde ${fmt(CERAMIC_PROMO.now)}`,
  "Garantía escrita de hasta $5.000.000 mientras tu vehículo está con nosotros",
  "Reserva por la web: recogida y entrega a domicilio gratis en Manizales",
];

const FAQS = [
  ["¿Dónde quedan?", "Carrera 27 #48-26, Manizales. En Waze o Google Maps aparecemos como “Esteticar Manizales”."],
  ["¿Cuánto cuesta el recubrimiento cerámico?", `Reservando por esta página tiene 50 % de descuento: desde ${fmt(CERAMIC_PROMO.now)} (precio regular desde ${fmt(CERAMIC_PROMO.before)}). El valor final depende del tipo y tamaño del vehículo y te lo confirmamos en la cotización.`],
  ["¿Cuánto se demora el Tratamiento 3 en 1?", "Entre 4 y 6 horas. Descontaminamos, corregimos y sellamos la pintura, y te entregamos el vehículo el mismo día."],
  ["¿Recogen el vehículo?", "Sí. Si reservas y pagas el anticipo por esta página, la recogida y la entrega dentro de Manizales son gratis. Por WhatsApp cuestan $9.000 las dos o $7.000 solo una."],
  ["¿Cómo pago la reserva por la web?", "Al reservar transfieres el 50 % del servicio por Nequi o Bre-B y subes la foto del comprobante. Lo revisamos, te confirmamos el día por WhatsApp y el resto lo pagas al recibir tu vehículo."],
  ["¿Cómo puedo pagar?", "Con Nequi, Daviplata, Bre-B, tarjeta débito o crédito, o en efectivo."],
  ["¿Cuánto dura el porcelanizado?", "Entre 6 y 12 meses según el uso y el cuidado. Recomendamos renovarlo cada año."],
];

// ─── Íconos propios (trazo uniforme 2) ──────────────────────────────
const I = {
  arrow: (p) => <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}><path d="M4 10h12M11 5l5 5-5 5" /></svg>,
  check: (p) => <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}><path d="M4 10.5l4 4 8-9" /></svg>,
  plus: (p) => <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" {...p}><path d="M10 4v12M4 10h12" /></svg>,
  menu: (p) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" {...p}><path d="M4 7h16M4 12h16M4 17h10" /></svg>,
  close: (p) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>,
  bag: (p) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true" {...p}><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 016 0v2" /></svg>,
  whatsapp: (p) => (
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" {...p}>
      <path d="M3.6 20.4l1.3-4.2A8.6 8.6 0 1 1 8 19.3z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path fill="currentColor" transform="translate(2.2 2.4) scale(0.8)" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
    </svg>
  ),
  star: (p) => <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true" {...p}><path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z" /></svg>,
};

const press = "transition-[transform,background-color,box-shadow,filter] duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A7009]";
const btnDark = `inline-flex items-center justify-center gap-2 rounded-full bg-[#141210] font-semibold text-white hover:bg-[#2a2622] ${press}`;
const btnWa = `inline-flex items-center justify-center gap-2 rounded-full bg-[#1FAF55] font-semibold text-white hover:bg-[#1a9a4b] ${press}`;
const btnGold = `inline-flex items-center justify-center gap-2 rounded-full bg-[#D4A017] font-semibold text-[#141210] hover:bg-[#c8970f] ${press}`;

// ─── Comparador antes / después ────────────────────────────────────
function BeforeAfter({ before, after, alt, className = "", eager = false, hint = false }) {
  const [pos, setPos] = useState(50);
  const [moved, setMoved] = useState(false);
  return (
    <div className={`relative overflow-hidden select-none bg-[#d9d4cc] ${className}`}>
      <img src={after} alt={`${alt}, después del trabajo`} className="loaded absolute inset-0 h-full w-full object-cover"
        loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} draggable={false} />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={before} alt={`${alt}, antes del trabajo`} className="loaded absolute inset-0 h-full w-full object-cover"
          loading={eager ? "eager" : "lazy"} draggable={false} />
      </div>
      <span className="absolute left-3 top-3 rounded-[4px] bg-[#141210]/80 px-2 py-1 text-[12px] font-semibold text-white">Antes</span>
      <span className="absolute right-3 top-3 rounded-[4px] bg-white/90 px-2 py-1 text-[12px] font-semibold text-[#141210]">Después</span>
      <div className="pointer-events-none absolute inset-y-0" style={{ left: `${pos}%` }}>
        <div className="absolute inset-y-0 -ml-px w-0.5 bg-white/90" />
        <div className="absolute top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-[0_4px_14px_rgba(20,18,16,0.35)]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#141210" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" /></svg>
        </div>
      </div>
      {hint && !moved && (
        <span className="pointer-events-none absolute bottom-3 left-3 rounded-[4px] bg-[#141210]/80 px-2 py-1 text-[12px] font-medium text-white">
          Arrastra para comparar
        </span>
      )}
      <input type="range" min="0" max="100" value={pos}
        onChange={(e) => { setPos(Number(e.target.value)); setMoved(true); }}
        aria-label={`Comparar antes y después: ${alt}`}
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
    </div>
  );
}

function H2({ children, className = "", light = false }) {
  return (
    <h2 className={`font-heading text-[30px] font-extrabold leading-[1.06] tracking-[-0.025em] [text-wrap:balance] sm:text-[42px] ${light ? "text-white" : "text-[#141210]"} ${className}`}>
      {children}
    </h2>
  );
}

// ─── Página ───────────────────────────────────────────────────────
export default function LandingV2() {
  const [cart, setCart] = useState([]);
  const [vehicle, setVehicle] = useState("car"); // car | truck | moto
  const [bookingOpen, setBookingOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [annIdx, setAnnIdx] = useState(0);
  const [toast, setToast] = useState(null);
  const [showAll, setShowAll] = useState(false);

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

  const isTruck = vehicle === "truck";
  const vehicleWord = vehicle === "moto" ? "moto" : isTruck ? "camioneta" : "carro";
  const priceFor = (s) => (isTruck && s.truckSurcharge ? s.price + s.truckSurcharge : s.price);
  const catalog = useMemo(
    () => SERVICES.filter((s) => s.category === (vehicle === "moto" ? "moto" : "car")),
    [vehicle]
  );
  const total = cart.reduce((sum, s) => sum + s.price, 0);
  const inCart = (id) => cart.some((s) => s.id === id);
  const isCeramic = (s) => s.id.startsWith("recubrimiento-ceramico");

  const quoteCeramic = () => {
    pixelContact("Cerámico promo web");
    window.open(WA(`Hola Esteticar, vi en la página web la promoción del 50 % en Recubrimiento Cerámico (desde ${fmt(CERAMIC_PROMO.now)}). Quiero cotizar para mi ${vehicleWord}.`), "_blank");
  };

  const add = (service, { open = false } = {}) => {
    if (isCeramic(service)) return quoteCeramic();
    if (service.cotizacion) {
      pixelContact(`Cotizar ${service.name}`);
      window.open(WA(`Hola Esteticar, quiero cotizar ${service.name} para mi ${vehicleWord}.`), "_blank");
      return;
    }
    const price = priceFor(service);
    if (!inCart(service.id)) track("AddToCart", { content_name: service.name, value: price });
    setCart((prev) => (prev.some((s) => s.id === service.id) ? prev : [...prev, { ...service, price, priceDisplay: fmt(price) }]));
    setToast(`${service.name} agregado`);
    if (open) {
      const items = inCart(service.id) ? cart.length : cart.length + 1;
      const value = inCart(service.id) ? total : total + price;
      track("InitiateCheckout", { num_items: items, value });
      setBookingOpen(true);
    }
  };
  const remove = (id) => setCart((prev) => prev.filter((s) => s.id !== id));

  const openBooking = () => {
    if (cart.length === 0) {
      document.getElementById("precios")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    track("InitiateCheckout", { num_items: cart.length, value: total });
    setBookingOpen(true);
  };

  const changeVehicle = (v) => { setVehicle(v); setCart([]); };

  const svc = (id) => SERVICES.find((s) => s.id === id);
  const navLinks = [["Precios", "#precios"], ["Cerámico −50 %", "#ceramico"], ["Resultados", "#resultados"], ["Garantía", "#garantia"], ["Ubicación", "#ubicacion"]];
  const waGeneral = WA("Hola Esteticar, quiero información sobre sus servicios.");

  return (
    <div className="min-h-screen bg-[#F7F5F0] font-body text-[#2b2723] antialiased">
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
      <header className="sticky top-0 z-40 border-b border-[#141210]/[0.07] bg-[#F7F5F0]/92 backdrop-blur-md">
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
            <a href={waGeneral} target="_blank" rel="noopener noreferrer" onClick={pixelContact}
              className={`h-11 px-4 text-[14px] max-sm:hidden ${btnWa}`}>
              <I.whatsapp /> WhatsApp
            </a>
            <button onClick={openBooking} className={`relative h-11 px-5 text-[14px] ${btnDark}`}>
              <I.bag /> Reservar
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
          <nav className="border-t border-[#141210]/[0.07] bg-[#F7F5F0] px-4 py-2 lg:hidden" aria-label="Menú móvil">
            {navLinks.map(([l, h]) => (
              <a key={h} href={h} onClick={() => setMenuOpen(false)} className="block py-3 text-[17px] font-semibold text-[#141210]">{l}</a>
            ))}
          </nav>
        )}
      </header>

      <main id="contenido">
        {/* Hero */}
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-16 pt-8 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pb-24 lg:pt-14">
          <div className="order-2 lg:order-1">
            <p className="text-[14px] font-semibold text-[#8a650a]">Detailing en Manizales · Carrera 27 #48-26</p>
            <h1 className="mt-4 font-heading text-[40px] font-extrabold leading-[1.02] tracking-[-0.035em] text-[#141210] [text-wrap:balance] sm:text-[56px] lg:text-[62px]">
              Tu carro, como el día que lo <span className="text-[#9A7009]">estrenaste</span>.
            </h1>
            <p className="mt-5 max-w-[34rem] text-[18px] leading-relaxed text-[#5a534b] [text-wrap:pretty]">
              Lavado, corrección de pintura, cerámico e interiores con precios publicados
              y garantía escrita de hasta $5.000.000. Reservando aquí, lo recogemos y te lo devolvemos gratis.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#precios" className={`h-14 px-7 text-[16px] ${btnDark}`}>
                Ver precios y reservar <I.arrow />
              </a>
              <a href={WA("Hola Esteticar, quiero que me asesoren sobre qué servicio necesita mi vehículo.")}
                target="_blank" rel="noopener noreferrer" onClick={pixelContact} className={`h-14 px-7 text-[16px] ${btnWa}`}>
                <I.whatsapp /> Cotiza por WhatsApp
              </a>
            </div>
            <p className="mt-6 text-[14px] leading-relaxed text-[#6b635a]">
              Pagas con Nequi, Daviplata, Bre-B, tarjeta o efectivo.
            </p>
            {GOOGLE_RATING && GOOGLE_REVIEW_COUNT && (
              <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 text-[15px]">
                <span className="flex text-[#E0A800]">{[0, 1, 2, 3, 4].map((i) => <I.star key={i} />)}</span>
                <strong className="tabular-nums">{GOOGLE_RATING.toLocaleString("es-CO")}</strong>
                <span className="text-[#6b635a]">· {GOOGLE_REVIEW_COUNT} reseñas en Google</span>
              </a>
            )}
          </div>
          <figure className="order-1 lg:order-2">
            <BeforeAfter before="/antes-2.webp" after="/despues-2.webp" alt="Toyota Land Cruiser Prado" eager hint
              className="aspect-[4/3] w-full rounded-[20px] shadow-[0_24px_60px_-24px_rgba(60,40,10,0.45)] lg:aspect-[6/5]" />
            <figcaption className="mt-3 flex items-baseline justify-between gap-4 text-[14px] text-[#6b635a]">
              <span><strong className="font-semibold text-[#141210]">Toyota Land Cruiser Prado</strong></span>
              <span>Foto real de nuestro taller</span>
            </figcaption>
          </figure>
        </section>

        {/* Datos clave (sin íconos de relleno) */}
        <section aria-label="Por qué Esteticar" className="border-y border-[#141210]/[0.08] bg-[#EFEBE3]">
          <dl className="mx-auto grid max-w-7xl grid-cols-2 divide-[#141210]/[0.08] px-4 sm:px-6 lg:grid-cols-4 lg:divide-x">
            {[
              ["$5.000.000", "de garantía escrita mientras tu vehículo está con nosotros"],
              ["Gratis", "recogida y entrega a domicilio reservando por la web"],
              ["Mismo día", "en lavados y tratamientos 3 en 1"],
              ["5 formas de pago", "Nequi, Daviplata, Bre-B, tarjeta y efectivo"],
            ].map(([k, v]) => (
              <div key={k} className="py-7 pr-4 lg:px-7 lg:first:pl-0">
                <dt className="font-heading text-[20px] font-extrabold tracking-[-0.02em] text-[#141210] sm:text-[26px]">{k}</dt>
                <dd className="mt-1 text-[14px] leading-snug text-[#5a534b]">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Promoción cerámico */}
        <section id="ceramico" className="scroll-mt-20 mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:pt-28">
          <div className="grid overflow-hidden rounded-[24px] bg-[#141210] text-white lg:grid-cols-[1.1fr_1fr]">
            <div className="relative min-h-[280px] lg:min-h-[460px]">
              <img src="/despues-1.webp" alt="BMW X7 con recubrimiento cerámico en el taller de Esteticar" loading="lazy"
                className="loaded absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[#141210]/30 lg:to-[#141210]" />
              <span className="absolute left-4 top-4 rounded-[4px] bg-[#D4A017] px-2.5 py-1.5 text-[13px] font-bold text-[#141210]">−50 % solo en la web</span>
            </div>
            <div className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:py-14 lg:pl-4 lg:pr-14">
              <H2 light>Recubrimiento cerámico a mitad de precio</H2>
              <p className="mt-4 max-w-md text-[17px] leading-relaxed text-white/75 [text-wrap:pretty]">
                Hasta 5 años de protección contra sol, lluvia ácida, químicos y micro-rayones, con brillo de concesionario.
                El descuento aplica cotizando desde esta página.
              </p>
              <div className="mt-8">
                <p className="text-[15px] text-white/60">
                  Antes desde <span className="tabular-nums line-through decoration-[#D4A017]/80">{fmt(CERAMIC_PROMO.before)}</span>
                </p>
                <p className="mt-1 font-heading text-[44px] font-extrabold leading-none tracking-[-0.03em] tabular-nums sm:text-[52px]">
                  <span className="mr-2 align-middle text-[17px] font-semibold tracking-normal text-white/70">Desde</span>{fmt(CERAMIC_PROMO.now)}
                </p>
                <p className="mt-3 max-w-md text-[13px] leading-relaxed text-white/55">
                  El valor final depende del tipo y tamaño del vehículo; te lo confirmamos en la cotización. Descuento válido solo para cotizaciones hechas desde la página web.
                </p>
              </div>
              <button onClick={quoteCeramic} className={`mt-8 h-14 w-full px-7 text-[16px] sm:w-auto sm:self-start ${btnGold}`}>
                <I.whatsapp /> Cotizar con el 50 %
              </button>
            </div>
          </div>
        </section>

        {/* Lo más pedido: composición asimétrica */}
        <section id="precios" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <H2>Lo que más nos piden</H2>
            <p className="max-w-sm text-[15px] text-[#5a534b]">Precios para carro. En camioneta, +$10.000 en lavados y tratamientos.</p>
          </div>
          <div className="mt-10 grid gap-4 lg:grid-cols-[1.35fr_1fr]">
            {(() => {
              const s = svc("tratamiento-3en1-maquina");
              return (
                <article className="flex flex-col rounded-[22px] bg-[#141210] p-7 text-white sm:p-10">
                  <p className="text-[14px] font-semibold text-[#D4A017]">El más completo en un día</p>
                  <h3 className="mt-2 font-heading text-[28px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[34px]">Tratamiento 3 en 1 a máquina</h3>
                  <p className="mt-4 font-heading text-[46px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">$350.000</p>
                  <p className="mt-2 text-[14px] text-white/60">5 a 6 horas · listo el mismo día</p>
                  <ul className="mt-7 grid gap-3 text-[15px] sm:grid-cols-2">
                    {["Descontaminación con arcilla", "Corrección con pulidora orbital", "Quita swirls y micro-rayones", "Sellado protector final"].map((b) => (
                      <li key={b} className="flex gap-2.5"><I.check className="mt-0.5 shrink-0 text-[#D4A017]" />{b}</li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-9">
                    <button onClick={() => add(s, { open: true })} className={`h-14 w-full px-7 text-[16px] sm:w-auto ${btnGold}`}>
                      {inCart(s.id) ? "Agregado · Reservar" : "Reservar"} <I.arrow />
                    </button>
                  </div>
                </article>
              );
            })()}
            <div className="grid gap-4">
              {[
                ["lavada-esencial-carro", "Lavada Esencial", "$49.000", "2 a 2,5 horas", "Lavado a dos baldes, secado con microfibra, rines y aspirada completa."],
                ["mantenimiento-interior-cojineria", "Interior: cojinería", "$290.000", "2 días", "Lavado de sillas y techo, limpieza y aspirada de carteras."],
              ].map(([id, name, price, time, desc]) => {
                const s = svc(id);
                return (
                  <article key={id} className="flex flex-col rounded-[18px] bg-white p-6 ring-1 ring-[#141210]/[0.07] sm:p-7">
                    <div className="flex items-baseline justify-between gap-4">
                      <h3 className="font-heading text-[21px] font-bold tracking-[-0.01em] text-[#141210]">{name}</h3>
                      <p className="font-heading text-[24px] font-extrabold tabular-nums text-[#141210]">{price}</p>
                    </div>
                    <p className="mt-1 text-[14px] text-[#6b635a]">{time}</p>
                    <p className="mt-3 text-[15px] leading-relaxed text-[#4a443d]">{desc}</p>
                    <button onClick={() => add(s, { open: true })}
                      className={`mt-5 h-12 self-start rounded-full px-5 text-[15px] font-semibold text-[#141210] ring-1 ring-[#141210]/20 hover:bg-[#141210] hover:text-white ${press}`}>
                      {inCart(id) ? "Agregado · Reservar" : "Reservar"}
                    </button>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Catálogo completo */}
          <div className="mt-16">
            <div className="flex flex-col gap-5 border-b border-[#141210]/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h3 className="font-heading text-[24px] font-extrabold tracking-[-0.02em] text-[#141210]">Todos los servicios</h3>
                <p className="mt-1 text-[15px] text-[#5a534b]">Agrega uno o varios y agenda en un solo paso.</p>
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
              {(showAll ? catalog : catalog.slice(0, 6)).map((s) => {
                const added = inCart(s.id);
                const ceramic = isCeramic(s);
                return (
                  <li key={s.id} className="flex items-center gap-4 py-5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] font-semibold leading-snug text-[#141210]">
                        {s.name}
                        {ceramic && <span className="ml-2 rounded-[4px] bg-[#D4A017] px-1.5 py-0.5 align-middle text-[12px] font-bold text-[#141210]">−50 % web</span>}
                      </p>
                      <p className="mt-1 line-clamp-2 max-w-2xl text-[14px] leading-relaxed text-[#5a534b]">{s.description}</p>
                      <p className="mt-1 text-[13px] text-[#857d73]">{s.time}</p>
                    </div>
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
            {catalog.length > 6 && (
              <button onClick={() => setShowAll((v) => !v)}
                className={`mt-2 h-12 w-full rounded-full text-[15px] font-semibold text-[#141210] ring-1 ring-[#141210]/15 hover:ring-[#141210]/40 ${press}`}>
                {showAll ? "Ver menos" : `Ver los ${catalog.length} servicios`}
              </button>
            )}
            <p className="mt-6 text-[15px] text-[#5a534b]">
              ¿Prefieres que te asesoremos?{" "}
              <a href={WA(cart.length ? `Hola Esteticar, quiero agendar: ${cart.map((c) => c.name).join(", ")} (${vehicleWord}). Total estimado ${fmt(total)}.` : "Hola Esteticar, quiero que me asesoren sobre qué servicio necesita mi vehículo.")}
                target="_blank" rel="noopener noreferrer" onClick={pixelContact} className="font-semibold text-[#14804a] underline underline-offset-4">
                {cart.length ? "Agenda esto por WhatsApp" : "Escríbenos por WhatsApp"}
              </a>
            </p>
          </div>
        </section>

        {/* Resultados: una grande y dos apiladas */}
        <section id="resultados" className="scroll-mt-20 border-t border-[#141210]/[0.08] bg-[#EFEBE3] py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <H2>Mismo taller. Otro vehículo.</H2>
                <p className="mt-3 max-w-xl text-[17px] text-[#5a534b]">Fotos de nuestro taller en Manizales, sin filtros. Arrastra cada una para ver el cambio.</p>
              </div>
              <a href={BRAND.instagramUrl} target="_blank" rel="noopener noreferrer"
                className="text-[15px] font-semibold text-[#141210] underline underline-offset-4">
                Más trabajos en Instagram
              </a>
            </div>
            <div className="mt-10 grid gap-x-5 gap-y-9 md:grid-cols-2">
              {[
                ["/antes-3.webp", "/despues-3.webp", "Chevrolet Camaro ZL1", "Tratamiento 3 en 1 a máquina", true],
                ["/antes-1.webp", "/despues-1.webp", "BMW X7", "Recubrimiento cerámico"],
                ["/motos/sucia.webp", "/motos/limpia.webp", "Motocicleta", "Porcelanizado"],
              ].map(([b, a, car, service, featured]) => (
                <figure key={car} className={featured ? "md:col-span-2" : ""}>
                  <BeforeAfter before={b} after={a} alt={car}
                    className={`rounded-[18px] shadow-[0_18px_44px_-28px_rgba(60,40,10,0.55)] ${featured ? "aspect-[4/3] md:aspect-[21/9]" : "aspect-[4/3]"}`} />
                  <figcaption className="mt-3 flex flex-col gap-0.5 border-b border-[#141210]/10 pb-3 text-[15px] sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                    <strong className="font-heading text-[17px] font-bold tracking-[-0.01em] text-[#141210]">{car}</strong>
                    <span className="text-[#6b635a] sm:text-right">{service}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Garantía sobre foto real del taller */}
        <section id="garantia" className="relative scroll-mt-20 overflow-hidden text-white">
          <img src="/despues-3.webp" alt="" aria-hidden="true" loading="lazy" className="loaded absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-[#141210]/80" />
          <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
            <div className="max-w-2xl">
              <H2 light>Si algo le pasa a tu vehículo con nosotros, respondemos hasta por $5.000.000.</H2>
              <ol className="mt-10 space-y-6">
                {[
                  ["Garantía escrita", "Cobertura de hasta $5.000.000 durante todo el tiempo que tu vehículo esté en el taller."],
                  ["Fotos al ingresar", "Registramos el estado de tu vehículo antes de empezar cualquier trabajo."],
                  ["Productos de alta gama", "Químicos profesionales importados de Estados Unidos, seguros para tu pintura."],
                ].map(([t, d], i) => (
                  <li key={t} className="grid grid-cols-[2.5rem_1fr] gap-3">
                    <span className="font-heading text-[22px] font-extrabold tabular-nums text-[#D4A017]">0{i + 1}</span>
                    <div>
                      <p className="text-[18px] font-semibold">{t}</p>
                      <p className="mt-1 text-[15px] leading-relaxed text-white/70">{d}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* Cómo funciona: lista, no tarjetas */}
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <H2>Así reservas</H2>
          <ol className="mt-10 grid border-t border-[#141210]/10 md:grid-cols-3">
            {[
              ["Eliges", "Mira precios y agrega lo que tu vehículo necesita."],
              ["Agendas", "Escoges día y hora y separas con el 50 %. Lo traes tú o lo recogemos gratis en tu casa u oficina."],
              ["Recibes", "Sigues tu vehículo desde el celular, te avisamos cuando esté listo y pagas el resto como prefieras."],
            ].map(([t, d], i) => (
              <li key={t} className="border-b border-[#141210]/10 py-7 md:border-b-0 md:border-r md:px-8 md:first:pl-0 md:last:border-r-0">
                <p className="font-heading text-[15px] font-bold tabular-nums text-[#9A7009]">Paso {i + 1}</p>
                <p className="mt-2 font-heading text-[24px] font-extrabold tracking-[-0.02em] text-[#141210]">{t}</p>
                <p className="mt-2 max-w-xs text-[15px] leading-relaxed text-[#5a534b]">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Reseñas: al perfil real */}
        <section className="border-y border-[#141210]/[0.08] bg-white">
          <div className="mx-auto flex max-w-7xl flex-col items-start gap-5 px-4 py-14 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <span className="flex text-[#E0A800]">{[0, 1, 2, 3, 4].map((i) => <I.star key={i} width="20" height="20" />)}</span>
              <p className="mt-3 font-heading text-[24px] font-extrabold tracking-[-0.02em] text-[#141210] sm:text-[28px]">
                {GOOGLE_RATING && GOOGLE_REVIEW_COUNT
                  ? `${GOOGLE_RATING.toLocaleString("es-CO")} de 5 en ${GOOGLE_REVIEW_COUNT} reseñas de Google`
                  : "Lee lo que dicen nuestros clientes en Google"}
              </p>
            </div>
            <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className={`h-12 px-6 text-[15px] ${btnDark}`}>
              Ver reseñas en Google <I.arrow />
            </a>
          </div>
        </section>

        {/* Preguntas frecuentes: todo visible, dos columnas */}
        <section id="preguntas" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <H2>Preguntas frecuentes</H2>
          <dl className="mt-10 grid gap-x-14 gap-y-9 md:grid-cols-2">
            {FAQS.map(([q, a]) => (
              <div key={q}>
                <dt className="text-[17px] font-semibold text-[#141210]">{q}</dt>
                <dd className="mt-2 text-[15px] leading-relaxed text-[#5a534b] [text-wrap:pretty]">{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Ubicación */}
        <section id="ubicacion" className="scroll-mt-20 border-t border-[#141210]/[0.08] bg-[#EFEBE3] py-20 lg:py-24">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <H2><span className="whitespace-nowrap">Carrera 27 #48-26,</span> Manizales</H2>
              <dl className="mt-8 space-y-5 text-[16px]">
                <div><dt className="font-semibold text-[#141210]">Horario</dt><dd className="mt-0.5 text-[#5a534b]">Lunes a viernes, 8:00 a.m. a 5:00 p.m. Sábados, 8:00 a.m. a 2:00 p.m.</dd></div>
                <div><dt className="font-semibold text-[#141210]">Recogida y entrega</dt><dd className="mt-0.5 text-[#5a534b]">Gratis reservando por la web. Por WhatsApp: las dos $9.000, solo una $7.000.</dd></div>
                <div><dt className="font-semibold text-[#141210]">Formas de pago</dt>
                  <dd className="mt-2 flex flex-wrap gap-2">
                    {PAYMENTS.map((p) => <span key={p} className="rounded-[6px] bg-white px-3 py-1.5 text-[14px] font-semibold text-[#141210] ring-1 ring-[#141210]/10">{p}</span>)}
                  </dd>
                </div>
                <div><dt className="font-semibold text-[#141210]">WhatsApp</dt><dd className="mt-0.5 tabular-nums text-[#5a534b]">{BRAND.whatsapp}</dd></div>
              </dl>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className={`h-12 px-6 text-[15px] ${btnDark}`}>Abrir en Google Maps</a>
                <a href={WAZE_URL} target="_blank" rel="noopener noreferrer"
                  className={`inline-flex h-12 items-center rounded-full px-6 text-[15px] font-semibold text-[#141210] ring-1 ring-[#141210]/20 hover:ring-[#141210]/50 ${press}`}>Abrir en Waze</a>
              </div>
            </div>
            <div className="overflow-hidden rounded-[18px] ring-1 ring-[#141210]/10">
              <iframe title="Mapa de Esteticar en Manizales" loading="lazy" referrerPolicy="no-referrer-when-downgrade"
                src="https://www.google.com/maps?q=Carrera+27+%2348-26+Manizales&output=embed"
                className="h-[360px] w-full lg:h-full lg:min-h-[440px]" />
            </div>
          </div>
        </section>

        {/* Cierre */}
        <section className="bg-[#141210] px-4 pb-16 pt-20 text-white sm:px-6">
          <div className="mx-auto max-w-7xl">
            <h2 className="max-w-3xl font-heading text-[34px] font-extrabold leading-[1.04] tracking-[-0.03em] [text-wrap:balance] sm:text-[54px]">
              Agenda hoy y recíbelo <span className="text-[#D4A017]">impecable</span>.
            </h2>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <a href="#precios" className={`h-14 px-8 text-[16px] ${btnGold}`}>Ver precios y reservar <I.arrow /></a>
              <a href={WA("Hola Esteticar, quiero agendar una cita.")} target="_blank" rel="noopener noreferrer" onClick={pixelContact}
                className={`h-14 px-8 text-[16px] ${btnWa}`}><I.whatsapp /> Escribir por WhatsApp</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#141210] px-4 pb-28 text-[14px] text-white/55 sm:px-6 sm:pb-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 border-t border-white/10 pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Esteticar Manizales · {BRAND.address}</p>
          <div className="flex gap-5">
            <a href={BRAND.instagramUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">Instagram</a>
            <a href={BRAND.facebookUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">Facebook</a>
            <a href="/portafolio" className="hover:text-white">Portafolio</a>
          </div>
        </div>
      </footer>

      {/* Barra fija inferior en celular */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#141210]/[0.08] bg-[#F7F5F0]/95 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:hidden">
        <div className="flex gap-2">
          <a href={waGeneral} target="_blank" rel="noopener noreferrer" onClick={pixelContact} aria-label="Escribir por WhatsApp"
            className={`h-[52px] w-[52px] shrink-0 ${btnWa}`}>
            <I.whatsapp width="22" height="22" />
          </a>
          <button onClick={openBooking} className={`h-[52px] flex-1 text-[16px] ${btnDark}`}>
            {cart.length > 0
              ? <span className="tabular-nums">Reservar {cart.length} {cart.length === 1 ? "servicio" : "servicios"} · {fmt(total)}</span>
              : <>Ver precios y reservar <I.arrow /></>}
          </button>
        </div>
      </div>

      <div className="hidden sm:block"><BotFloatButton /></div>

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
        onOpenChat={() => window.open(WA("Hola, acabo de reservar en la página de Esteticar. Quiero confirmar mi cita."), "_blank")}
      />
    </div>
  );
}
