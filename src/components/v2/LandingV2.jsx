import React, { useState, useEffect, useMemo } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Check, ShieldCheck, Truck, Clock, MapPin, Star, ChevronDown, Plus, ArrowRight,
  MessageCircle, Sparkles, Car, Bike, ShoppingBag, Navigation as NavIcon, BadgeCheck,
  CalendarCheck, X, Menu, Droplets,
} from "lucide-react";
import { BRAND, SERVICES } from "../../lib/constants";
import { pixelViewContent, pixelContact, pixelInitiateCheckout } from "../../lib/pixel";
import BookingPanel from "../BookingPanel";
import BotFloatButton from "../BotFloatButton";

const _supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

// ─── Prueba social ────────────────────────────────────────────────
// Llenar SOLO con los datos reales del perfil de Google (calificación y
// número de reseñas). Mientras estén en null, la página no muestra cifras.
const GOOGLE_RATING = null;        // ej: 4.9
const GOOGLE_REVIEW_COUNT = null;  // ej: 182
const GOOGLE_REVIEWS_URL = "https://www.google.com/maps/search/?api=1&query=Esteticar+Manizales";

const WA = (text) => `https://wa.me/573156071041?text=${encodeURIComponent(text)}`;
const MAPS_URL = "https://www.google.com/maps/search/?api=1&query=Carrera+27+%2348-26+Manizales";
const WAZE_URL = "https://waze.com/ul?q=Carrera%2027%20%2348-26%20Manizales";
const fmt = (n) => `$${n.toLocaleString("es-CO")}`;

const ANNOUNCEMENTS = [
  "Garantía escrita de hasta $5.000.000 COP mientras tu vehículo está con nosotros",
  "Recogida y entrega a domicilio en Manizales desde $9.000",
  "Lun a vie 8:00–5:00 · Sáb 8:00–2:00 · Carrera 27 #48-26",
];

const FAQS = [
  ["¿Dónde quedan?", "Carrera 27 #48-26, Manizales, Caldas. Nos encuentras en Waze o Google Maps como “Esteticar Manizales”."],
  ["¿Cuánto cuesta el recubrimiento cerámico?", "Entre $2.400.000 y $3.000.000 COP según el vehículo. Incluye cotización en persona, preparación de la pintura y garantía escrita."],
  ["¿Cuánto dura el Tratamiento 3 en 1?", "Entre 4 y 6 horas. Descontaminamos, corregimos y sellamos la pintura, y te entregamos el vehículo el mismo día."],
  ["¿Recogen el vehículo?", "Sí. Recogida y entrega a domicilio desde $9.000 dentro de Manizales; solo recogida o solo entrega desde $7.000. Si lo traes y lo recoges tú, no tiene costo."],
  ["¿Cuánto dura el porcelanizado?", "Aproximadamente de 6 a 12 meses según el uso y el cuidado. Recomendamos renovarlo cada año."],
  ["¿Qué pasa si algo le ocurre a mi vehículo?", "Mientras está bajo nuestra custodia, tu vehículo está respaldado por nuestra garantía de hasta $5.000.000 COP."],
];

// Paquetes estrella (bueno / mejor / el mejor)
const TIERS = [
  {
    id: "lavada-esencial-carro",
    tier: "Mantenimiento",
    title: "Lavada Esencial",
    price: "$49.000",
    time: "2 a 2,5 horas",
    bullets: ["Lavado con protocolo de dos baldes", "Secado con microfibra premium", "Limpieza de rines", "Aspirada completa"],
  },
  {
    id: "tratamiento-3en1-maquina",
    tier: "Recomendado",
    title: "Tratamiento 3 en 1 a Máquina",
    price: "$350.000",
    time: "Listo el mismo día",
    featured: true,
    bullets: ["Descontaminación de pintura con arcilla", "Corrección con pulidora orbital DA", "Elimina swirl marks y micro-rayones", "Sellado protector final"],
  },
  {
    id: "recubrimiento-ceramico",
    tier: "Protección máxima",
    title: "Recubrimiento Cerámico",
    pricePrefix: "Desde",
    price: "$2.400.000",
    time: "2 días",
    quote: true,
    bullets: ["Hasta 5 años de protección", "Brillo profundo de concesionario", "Repele agua, químicos y rayos UV", "Cotización en persona y garantía escrita"],
  },
];

// ─── Comparador antes / después (accesible: es un range) ─────────────
function BeforeAfter({ before, after, alt, className = "", eager = false, hint = false }) {
  const [pos, setPos] = useState(50);
  return (
    <div className={`relative overflow-hidden select-none bg-neutral-200 ${className}`}>
      <img src={after} alt={`${alt} — después`} className="loaded absolute inset-0 w-full h-full object-cover"
        loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} draggable={false} />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={before} alt={`${alt} — antes`} className="loaded absolute inset-0 w-full h-full object-cover"
          loading={eager ? "eager" : "lazy"} draggable={false} />
      </div>
      <span className="absolute top-3 left-3 rounded-full bg-black/70 px-3 py-1 text-[12px] font-semibold text-white">Antes</span>
      <span className="absolute top-3 right-3 rounded-full bg-white/90 px-3 py-1 text-[12px] font-semibold text-black">Después</span>
      <div className="pointer-events-none absolute inset-y-0" style={{ left: `${pos}%` }}>
        <div className="absolute inset-y-0 -ml-px w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.4)]" />
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-lg">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" /></svg>
        </div>
      </div>
      {hint && pos === 50 && (
        <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-[12px] font-medium text-white">
          Desliza para comparar
        </span>
      )}
      <input type="range" min="0" max="100" value={pos} onChange={(e) => setPos(Number(e.target.value))}
        aria-label={`Comparar antes y después: ${alt}`}
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
    </div>
  );
}

function Stars({ className = "" }) {
  return (
    <span className={`inline-flex gap-0.5 ${className}`} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => <Star key={i} size={15} className="fill-[#F5B301] text-[#F5B301]" />)}
    </span>
  );
}

function SectionTitle({ eyebrow, title, sub, center = false, dark = false }) {
  return (
    <div className={`${center ? "text-center mx-auto" : ""} max-w-2xl`}>
      {eyebrow && <p className={`text-[13px] font-bold uppercase tracking-[0.14em] ${dark ? "text-[#D4A017]" : "text-[#9A7009]"}`}>{eyebrow}</p>}
      <h2 className={`mt-3 font-heading text-[32px] sm:text-[44px] font-extrabold leading-[1.05] tracking-[-0.02em] ${dark ? "text-white" : "text-neutral-950"}`}>{title}</h2>
      {sub && <p className={`mt-4 text-[17px] leading-relaxed ${dark ? "text-white/70" : "text-neutral-600"}`}>{sub}</p>}
    </div>
  );
}

// ─── Página ───────────────────────────────────────────────────────
export default function LandingV2() {
  const [cart, setCart] = useState([]);
  const [vehicle, setVehicle] = useState("car"); // car | truck | moto
  const [bookingOpen, setBookingOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [annIdx, setAnnIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState(0);
  const [toast, setToast] = useState(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const key = "ev_sid";
    let sid = sessionStorage.getItem(key);
    if (!sid) { sid = `w_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`; sessionStorage.setItem(key, sid); }
    _supabase.from("page_views").insert({ session_id: sid, referrer: document.referrer || "direct" }).then(() => {});
  }, []);

  useEffect(() => {
    const t = setInterval(() => setAnnIdx((i) => (i + 1) % ANNOUNCEMENTS.length), 4500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const isTruck = vehicle === "truck";
  const priceFor = (s) => (isTruck && s.truckSurcharge ? s.price + s.truckSurcharge : s.price);
  const catalog = useMemo(
    () => SERVICES.filter((s) => s.category === (vehicle === "moto" ? "moto" : "car")),
    [vehicle]
  );
  const total = cart.reduce((sum, s) => sum + s.price, 0);
  const inCart = (id) => cart.some((s) => s.id === id);

  const add = (service, { open = false } = {}) => {
    if (service.cotizacion) {
      pixelContact();
      window.open(WA(`Hola Esteticar, quiero cotizar ${service.name} para mi ${vehicle === "moto" ? "moto" : isTruck ? "camioneta" : "carro"}.`), "_blank");
      return;
    }
    const price = priceFor(service);
    pixelViewContent(service.name, price);
    setCart((prev) => (prev.some((s) => s.id === service.id) ? prev : [
      ...prev,
      { ...service, price, priceDisplay: fmt(price) },
    ]));
    setToast(`${service.name} agregado`);
    if (open) { pixelInitiateCheckout(cart.length + 1); setBookingOpen(true); }
  };
  const remove = (id) => setCart((prev) => prev.filter((s) => s.id !== id));

  const openBooking = () => {
    if (cart.length === 0) {
      document.getElementById("precios")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    pixelInitiateCheckout(cart.length);
    setBookingOpen(true);
  };

  const changeVehicle = (v) => { setVehicle(v); setCart([]); };

  const hero = { before: "/antes-2.webp", after: "/despues-2.webp" };
  const results = [
    { before: "/antes-1.webp", after: "/despues-1.webp", car: "BMW X7", service: "Recubrimiento cerámico" },
    { before: "/antes-3.webp", after: "/despues-3.webp", car: "Chevrolet Camaro ZL1", service: "Tratamiento 3 en 1 a máquina" },
    { before: "/motos/sucia.webp", after: "/motos/limpia.webp", car: "Motocicleta", service: "Porcelanizado" },
  ];

  const navLinks = [
    ["Precios", "#precios"], ["Resultados", "#resultados"], ["Garantía", "#garantia"],
    ["Preguntas", "#preguntas"], ["Ubicación", "#ubicacion"],
  ];

  return (
    <div className="min-h-screen bg-[#FAFAF7] font-body text-neutral-900 antialiased">
      {/* 1 · Barra de anuncios */}
      <div className="bg-neutral-950 text-white">
        <p key={annIdx} className="mx-auto max-w-7xl px-4 py-2.5 text-center text-[13px] font-medium animate-fade-in">
          {ANNOUNCEMENTS[annIdx]}
        </p>
      </div>

      {/* 2 · Encabezado fijo */}
      <header className="sticky top-0 z-40 border-b border-black/[0.06] bg-[#FAFAF7]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#" aria-label="Esteticar, inicio" className="flex items-center">
            <img src="/logo-hero.webp" alt="Esteticar" className="h-9 w-auto" />
          </a>
          <nav className="hidden items-center gap-8 lg:flex" aria-label="Principal">
            {navLinks.map(([l, h]) => (
              <a key={h} href={h} className="text-[15px] font-medium text-neutral-700 hover:text-neutral-950">{l}</a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <a href={WA("Hola Esteticar, quiero información sobre sus servicios.")} target="_blank" rel="noopener noreferrer"
              onClick={pixelContact}
              className="hidden sm:inline-flex h-11 items-center gap-2 rounded-full bg-[#25D366] px-4 text-[14px] font-semibold text-white hover:brightness-95">
              <MessageCircle size={17} /> WhatsApp
            </a>
            <button onClick={openBooking}
              className="relative inline-flex h-11 items-center gap-2 rounded-full bg-neutral-950 px-5 text-[14px] font-semibold text-white hover:bg-neutral-800">
              <ShoppingBag size={17} /> Reservar
              {cart.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#D4A017] px-1 text-[11px] font-bold text-black">{cart.length}</span>
              )}
            </button>
            <button onClick={() => setMenuOpen((o) => !o)} aria-label="Abrir menú" aria-expanded={menuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full lg:hidden">
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-black/[0.06] bg-[#FAFAF7] px-4 py-3 lg:hidden" aria-label="Menú móvil">
            {navLinks.map(([l, h]) => (
              <a key={h} href={h} onClick={() => setMenuOpen(false)} className="block py-3 text-[17px] font-semibold">{l}</a>
            ))}
          </nav>
        )}
      </header>

      <main>
        {/* 3 · Hero */}
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-14 pt-8 sm:px-6 lg:grid-cols-[1.02fr_1fr] lg:gap-14 lg:pb-20 lg:pt-14">
          <div className="order-2 lg:order-1">
            <p className="inline-flex items-center gap-2 rounded-full bg-[#D4A017]/15 px-3 py-1.5 text-[13px] font-bold text-[#7A5A06]">
              <MapPin size={14} /> Detailing premium en Manizales
            </p>
            <h1 className="mt-5 font-heading text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em] text-neutral-950 sm:text-[56px] lg:text-[64px]">
              Tu carro, como el día que lo <span className="text-[#9A7009]">estrenaste</span>.
            </h1>
            <p className="mt-5 max-w-xl text-[18px] leading-relaxed text-neutral-600">
              Lavado, corrección de pintura, cerámico e interiores con precios publicados
              y garantía escrita de hasta $5.000.000. Si quieres, lo recogemos y te lo devolvemos.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#precios"
                className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-neutral-950 px-7 text-[16px] font-semibold text-white hover:bg-neutral-800">
                Ver precios y reservar <ArrowRight size={18} />
              </a>
              <a href={WA("Hola Esteticar, quiero que me asesoren sobre qué servicio necesita mi vehículo.")} target="_blank" rel="noopener noreferrer"
                onClick={pixelContact}
                className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-[#25D366] px-7 text-[16px] font-semibold text-white hover:brightness-95">
                <MessageCircle size={18} /> Cotiza por WhatsApp
              </a>
            </div>
            <ul className="mt-7 grid gap-2.5 text-[15px] text-neutral-700 sm:grid-cols-2">
              {["Precios claros desde $49.000", "Muchos servicios listos el mismo día", "Recogida a domicilio desde $9.000", "Productos americanos de alta gama"].map((t) => (
                <li key={t} className="flex items-center gap-2"><Check size={17} className="shrink-0 text-[#9A7009]" strokeWidth={3} />{t}</li>
              ))}
            </ul>
            {GOOGLE_RATING && GOOGLE_REVIEW_COUNT && (
              <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-2 text-[15px]">
                <Stars /> <strong>{GOOGLE_RATING.toLocaleString("es-CO")}</strong>
                <span className="text-neutral-600">· {GOOGLE_REVIEW_COUNT} reseñas en Google</span>
              </a>
            )}
          </div>
          <figure className="order-1 lg:order-2">
            <BeforeAfter before={hero.before} after={hero.after} alt="Toyota Land Cruiser Prado" eager hint
              className="aspect-[4/3] w-full rounded-3xl shadow-[0_30px_80px_-20px_rgba(0,0,0,0.35)] lg:aspect-[5/4]" />
            <figcaption className="mt-3 flex items-center justify-between text-[14px] text-neutral-600">
              <span><strong className="text-neutral-900">Toyota Land Cruiser Prado</strong></span>
              <span>Foto real de nuestro taller</span>
            </figcaption>
          </figure>
        </section>

        {/* 4 · Barra de confianza */}
        <section aria-label="Por qué Esteticar" className="border-y border-black/[0.06] bg-white">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-4">
            {[
              [ShieldCheck, "Garantía $5.000.000", "Escrita, mientras está con nosotros"],
              [Truck, "Recogida a domicilio", "En Manizales desde $9.000"],
              [Clock, "Entrega el mismo día", "En lavados y tratamientos 3 en 1"],
              [BadgeCheck, "Sin sorpresas", "El precio que ves es el que pagas"],
            ].map(([Icon, t, s]) => (
              <div key={t} className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#D4A017]/15 text-[#7A5A06]"><Icon size={21} /></span>
                <div><p className="text-[15px] font-bold leading-tight">{t}</p><p className="mt-1 text-[14px] leading-snug text-neutral-600">{s}</p></div>
              </div>
            ))}
          </div>
        </section>

        {/* 5 · Paquetes estrella */}
        <section id="precios" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <SectionTitle center eyebrow="Los más pedidos" title="Elige el nivel de cuidado"
            sub="Tres formas de dejar tu carro impecable. Precios para carro; camioneta +$10.000 en servicios marcados." />
          <div className="mt-12 grid gap-5 lg:grid-cols-3 lg:items-stretch">
            {TIERS.map((t) => {
              const svc = SERVICES.find((s) => s.id === t.id);
              const added = inCart(t.id);
              return (
                <article key={t.id}
                  className={`relative flex flex-col rounded-3xl p-7 sm:p-8 ${t.featured
                    ? "bg-neutral-950 text-white shadow-[0_30px_80px_-25px_rgba(0,0,0,0.6)] lg:-my-4 lg:py-12"
                    : "border border-black/[0.08] bg-white"}`}>
                  {t.featured && (
                    <span className="absolute -top-3.5 left-7 inline-flex items-center gap-1.5 rounded-full bg-[#D4A017] px-3 py-1.5 text-[12px] font-bold text-black">
                      <Sparkles size={13} /> Recomendado
                    </span>
                  )}
                  <p className={`text-[13px] font-bold uppercase tracking-[0.12em] ${t.featured ? "text-[#D4A017]" : "text-[#9A7009]"}`}>{t.tier}</p>
                  <h3 className="mt-2 font-heading text-[24px] font-extrabold leading-tight">{t.title}</h3>
                  <p className="mt-5 font-heading text-[34px] sm:text-[40px] font-extrabold tracking-tight">{t.pricePrefix && <span className="mr-2 align-middle text-[16px] font-semibold">{t.pricePrefix}</span>}{t.price}</p>
                  <p className={`mt-1 flex items-center gap-1.5 text-[14px] ${t.featured ? "text-white/70" : "text-neutral-600"}`}><Clock size={14} /> {t.time}</p>
                  <ul className="mt-6 flex-1 space-y-3">
                    {t.bullets.map((b) => (
                      <li key={b} className="flex gap-2.5 text-[15px]">
                        <Check size={18} strokeWidth={3} className={`mt-0.5 shrink-0 ${t.featured ? "text-[#D4A017]" : "text-[#9A7009]"}`} />{b}
                      </li>
                    ))}
                  </ul>
                  <button onClick={() => svc && add(svc, { open: !t.quote })}
                    className={`mt-8 inline-flex h-13 min-h-[52px] items-center justify-center gap-2 rounded-full px-6 text-[16px] font-semibold ${t.featured
                      ? "bg-[#D4A017] text-black hover:bg-[#E3B12A]"
                      : "bg-neutral-950 text-white hover:bg-neutral-800"}`}>
                    {t.quote ? <>Cotizar por WhatsApp <MessageCircle size={18} /></> : added ? <>Agregado · Reservar <ArrowRight size={18} /></> : <>Reservar ahora <ArrowRight size={18} /></>}
                  </button>
                </article>
              );
            })}
          </div>

          {/* 6 · Catálogo completo */}
          <div className="mt-20 rounded-3xl border border-black/[0.08] bg-white p-5 sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-heading text-[24px] font-extrabold">Todos los servicios</h3>
                <p className="mt-1 text-[15px] text-neutral-600">Agrega uno o varios y agenda en un solo paso.</p>
              </div>
              <div role="tablist" aria-label="Tipo de vehículo" className="inline-flex rounded-full bg-neutral-100 p-1">
                {[["car", "Carro", Car], ["truck", "Camioneta", Car], ["moto", "Moto", Bike]].map(([id, label, Icon]) => (
                  <button key={id} role="tab" aria-selected={vehicle === id} onClick={() => changeVehicle(id)}
                    className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-semibold ${vehicle === id ? "bg-white shadow-sm" : "text-neutral-600"}`}>
                    <Icon size={16} /> {label}
                  </button>
                ))}
              </div>
            </div>
            <ul className="mt-6 divide-y divide-black/[0.06]">
              {(showAll ? catalog : catalog.slice(0, 6)).map((s) => {
                const added = inCart(s.id);
                const price = priceFor(s);
                return (
                  <li key={s.id} className="flex items-center gap-4 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] font-semibold leading-snug">{s.name}</p>
                      <p className="mt-1 line-clamp-2 text-[14px] text-neutral-600">{s.description}</p>
                      <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-neutral-500"><Clock size={13} /> {s.time}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <p className="text-[16px] font-bold">{s.cotizacion ? "A cotizar" : s.price ? fmt(price) : s.priceDisplay}</p>
                      <button onClick={() => (added ? remove(s.id) : add(s))}
                        aria-label={added ? `Quitar ${s.name}` : s.cotizacion ? `Cotizar ${s.name}` : `Agregar ${s.name}`}
                        className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold ${added
                          ? "bg-[#D4A017] text-black"
                          : "border border-black/15 hover:border-black/40"}`}>
                        {added ? <><Check size={15} strokeWidth={3} /> Agregado</> : s.cotizacion ? <>Cotizar</> : <><Plus size={15} strokeWidth={3} /> Agregar</>}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {catalog.length > 6 && (
              <button onClick={() => setShowAll((v) => !v)}
                className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-black/15 text-[15px] font-semibold hover:border-black/40">
                {showAll ? "Ver menos" : `Ver los ${catalog.length} servicios`}
                <ChevronDown size={18} className={showAll ? "rotate-180" : ""} />
              </button>
            )}
            <p className="mt-6 text-center text-[15px] text-neutral-600">
              ¿Prefieres que te asesoremos?{" "}
              <a href={WA(cart.length ? `Hola Esteticar, quiero agendar: ${cart.map((c) => c.name).join(", ")} (${vehicle === "moto" ? "moto" : isTruck ? "camioneta" : "carro"}). Total estimado ${fmt(total)}.` : "Hola Esteticar, quiero que me asesoren sobre qué servicio necesita mi vehículo.")}
                target="_blank" rel="noopener noreferrer" onClick={pixelContact} className="font-semibold text-[#128C7E] underline underline-offset-4">
                {cart.length ? "Agenda esto por WhatsApp" : "Escríbenos por WhatsApp"}
              </a>
            </p>
          </div>
        </section>

        {/* 7 · Resultados reales */}
        <section id="resultados" className="scroll-mt-20 bg-white py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <SectionTitle eyebrow="Resultados reales" title="Mismo taller. Otro vehículo."
                sub="Fotos de nuestro taller en Manizales, sin filtros. Desliza cada foto para ver el cambio." />
              <a href={BRAND.instagramUrl} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-[15px] font-semibold underline underline-offset-4">
                Ver más en Instagram {BRAND.instagram} <ArrowRight size={16} />
              </a>
            </div>
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {results.map((r) => (
                <figure key={r.car}>
                  <BeforeAfter before={r.before} after={r.after} alt={r.car} className="aspect-[4/3] rounded-2xl" />
                  <figcaption className="mt-3 text-[15px]"><strong>{r.car}</strong> <span className="text-neutral-600">· {r.service}</span></figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* 8 · Garantía */}
        <section id="garantia" className="scroll-mt-20 bg-neutral-950 py-20 text-white lg:py-28">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
            <div>
              <SectionTitle dark eyebrow="Garantía Esteticar" title="Tu vehículo, respaldado hasta por $5.000.000"
                sub="Mientras tu vehículo está bajo nuestra custodia, lo respalda una garantía escrita de hasta $5.000.000 COP. Lo registramos con fotos al ingresar y te lo entregamos con el mismo cuidado." />
              <a href="#precios" className="mt-8 inline-flex h-14 items-center gap-2 rounded-full bg-[#D4A017] px-7 text-[16px] font-semibold text-black hover:bg-[#E3B12A]">
                Reservar con garantía <ArrowRight size={18} />
              </a>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                [ShieldCheck, "Garantía escrita", "Cobertura de hasta $5.000.000 durante toda la permanencia."],
                [CalendarCheck, "Registro al ingresar", "Fotos de tu vehículo antes de empezar cualquier trabajo."],
                [Droplets, "Productos de alta gama", "Químicos americanos profesionales, seguros para tu pintura."],
                [BadgeCheck, "Precio cerrado", "Lo que acordamos es lo que pagas. Sin cobros sorpresa."],
              ].map(([Icon, t, s]) => (
                <div key={t} className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
                  <Icon size={24} className="text-[#D4A017]" />
                  <p className="mt-4 text-[17px] font-bold">{t}</p>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-white/65">{s}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 9 · Cómo funciona */}
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <SectionTitle center eyebrow="Así de fácil" title="Reserva en menos de un minuto" />
          <ol className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              ["1", "Elige tu servicio", "Mira precios y agrega lo que tu vehículo necesita."],
              ["2", "Escoge día y entrega", "Lo traes tú o lo recogemos en tu casa u oficina."],
              ["3", "Recíbelo impecable", "Te avisamos por WhatsApp cuando esté listo."],
            ].map(([n, t, s]) => (
              <li key={n} className="rounded-3xl border border-black/[0.08] bg-white p-7">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-950 font-heading text-[18px] font-extrabold text-white">{n}</span>
                <p className="mt-5 font-heading text-[20px] font-extrabold">{t}</p>
                <p className="mt-2 text-[15px] leading-relaxed text-neutral-600">{s}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* 10 · Reseñas (sin inventar cifras: enlace al perfil real) */}
        <section className="bg-[#F3F0EA] py-16">
          <div className="mx-auto flex max-w-4xl flex-col items-center gap-5 px-4 text-center">
            <Stars className="scale-125" />
            <h2 className="font-heading text-[28px] font-extrabold leading-tight sm:text-[36px]">
              {GOOGLE_RATING && GOOGLE_REVIEW_COUNT
                ? `${GOOGLE_RATING.toLocaleString("es-CO")} de 5 en ${GOOGLE_REVIEW_COUNT} reseñas de Google`
                : "Lee lo que dicen nuestros clientes en Google"}
            </h2>
            <p className="max-w-xl text-[16px] text-neutral-600">Reseñas reales y verificadas, directamente en nuestro perfil de Google.</p>
            <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer"
              className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold shadow-sm hover:shadow">
              Ver reseñas en Google <ArrowRight size={17} />
            </a>
          </div>
        </section>

        {/* 11 · Preguntas frecuentes */}
        <section id="preguntas" className="scroll-mt-20 mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:py-28">
          <SectionTitle center eyebrow="Preguntas frecuentes" title="Todo lo que necesitas saber" />
          <div className="mt-10 divide-y divide-black/[0.08] rounded-3xl border border-black/[0.08] bg-white">
            {FAQS.map(([q, a], i) => (
              <div key={q}>
                <button onClick={() => setOpenFaq(openFaq === i ? -1 : i)} aria-expanded={openFaq === i}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-[17px] font-semibold">
                  {q}
                  <ChevronDown size={20} className={`shrink-0 transition-transform ${openFaq === i ? "rotate-180" : ""}`} />
                </button>
                {openFaq === i && <p className="px-6 pb-6 text-[16px] leading-relaxed text-neutral-600">{a}</p>}
              </div>
            ))}
          </div>
        </section>

        {/* 12 · Ubicación y cierre */}
        <section id="ubicacion" className="scroll-mt-20 bg-white py-20 lg:py-28">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-2">
            <div>
              <SectionTitle eyebrow="Visítanos" title="Carrera 27 #48-26, Manizales" />
              <dl className="mt-8 space-y-4 text-[16px]">
                <div className="flex gap-3"><Clock size={20} className="mt-0.5 shrink-0 text-[#9A7009]" /><div><dt className="font-semibold">Horario</dt><dd className="text-neutral-600">Lunes a viernes 8:00 a.m. – 5:00 p.m. · Sábados 8:00 a.m. – 2:00 p.m.</dd></div></div>
                <div className="flex gap-3"><Truck size={20} className="mt-0.5 shrink-0 text-[#9A7009]" /><div><dt className="font-semibold">Recogida y entrega</dt><dd className="text-neutral-600">Recogida y entrega $9.000 · Solo una de las dos $7.000 · Tú lo traes: gratis</dd></div></div>
                <div className="flex gap-3"><MessageCircle size={20} className="mt-0.5 shrink-0 text-[#9A7009]" /><div><dt className="font-semibold">WhatsApp</dt><dd className="text-neutral-600">{BRAND.whatsapp}</dd></div></div>
              </dl>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center gap-2 rounded-full bg-neutral-950 px-6 text-[15px] font-semibold text-white"><NavIcon size={17} /> Google Maps</a>
                <a href={WAZE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center gap-2 rounded-full border border-black/15 px-6 text-[15px] font-semibold"><NavIcon size={17} /> Waze</a>
              </div>
            </div>
            <div className="overflow-hidden rounded-3xl border border-black/[0.08] bg-neutral-100">
              <iframe title="Mapa de Esteticar Manizales" loading="lazy" referrerPolicy="no-referrer-when-downgrade"
                src="https://www.google.com/maps?q=Carrera+27+%2348-26+Manizales&output=embed"
                className="h-[360px] w-full lg:h-full lg:min-h-[420px]" />
            </div>
          </div>
        </section>

        <section className="bg-neutral-950 px-4 py-20 text-center text-white">
          <h2 className="mx-auto max-w-3xl font-heading text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[52px]">
            Tu carro merece verse <span className="text-[#D4A017]">así</span> todos los días.
          </h2>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <a href="#precios" className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-[#D4A017] px-8 text-[16px] font-semibold text-black hover:bg-[#E3B12A]">
              Ver precios y reservar <ArrowRight size={18} />
            </a>
            <a href={WA("Hola Esteticar, quiero agendar una cita.")} target="_blank" rel="noopener noreferrer" onClick={pixelContact}
              className="inline-flex h-14 items-center justify-center gap-2 rounded-full border border-white/25 px-8 text-[16px] font-semibold hover:border-white/60">
              <MessageCircle size={18} /> Escribir por WhatsApp
            </a>
          </div>
        </section>
      </main>

      <footer className="bg-neutral-950 px-4 pb-28 pt-4 text-white/60 sm:pb-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-[14px] sm:flex-row">
          <img src="/logo-hero.webp" alt="Esteticar" className="h-8 w-auto" />
          <p>© {new Date().getFullYear()} Esteticar Manizales · {BRAND.address}</p>
          <div className="flex gap-5">
            <a href={BRAND.instagramUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">Instagram</a>
            <a href={BRAND.facebookUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">Facebook</a>
            <a href="/portafolio" className="hover:text-white">Portafolio</a>
          </div>
        </div>
      </footer>

      {/* Barra fija inferior en celular */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.08] bg-white/95 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:hidden">
        <div className="flex gap-2">
          <a href={WA("Hola Esteticar, quiero información sobre sus servicios.")} target="_blank" rel="noopener noreferrer" onClick={pixelContact}
            aria-label="Escribir por WhatsApp"
            className="inline-flex h-13 min-h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white">
            <MessageCircle size={22} />
          </a>
          <button onClick={openBooking}
            className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-neutral-950 text-[16px] font-semibold text-white">
            {cart.length > 0
              ? <>Reservar {cart.length} {cart.length === 1 ? "servicio" : "servicios"} · {fmt(total)}</>
              : <>Ver precios y reservar <ArrowRight size={18} /></>}
          </button>
        </div>
      </div>

      {/* Botón de WhatsApp flotante solo en computador (en celular está en la barra) */}
      <div className="hidden sm:block"><BotFloatButton /></div>

      {/* Aviso de agregado */}
      {toast && (
        <div role="status" className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full bg-neutral-950 px-5 py-3 text-[14px] font-semibold text-white shadow-xl animate-fade-in">
          <Check size={16} strokeWidth={3} className="mr-1.5 inline text-[#D4A017]" />{toast}
        </div>
      )}

      <BookingPanel
        isOpen={bookingOpen}
        onClose={() => setBookingOpen(false)}
        services={cart}
        onRemoveService={remove}
        vehicleType={vehicle}
        onOpenChat={() => window.open(WA("Hola, acabo de seleccionar mis servicios en la página de Esteticar. Quiero confirmar mi reserva y coordinar los detalles."), "_blank")}
      />
    </div>
  );
}
