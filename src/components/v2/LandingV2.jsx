import React, { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { createClient } from "@supabase/supabase-js";
import { BRAND, SERVICES } from "../../lib/constants";
import { track } from "../../lib/track";
import BookingPanel from "../BookingPanel";
import PaymentLogos from "./PaymentLogos";
import { I, press, btnDark, btnGold, BeforeAfter, H2, fmt, CERAMIC_PROMO, WebPerks, ServiceThumb, useNextSlot, LiveDot, srcSetOf } from "./shared";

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

const HERO_PERKS = [
  ["truck", "Recogida gratis", "en Manizales"],
  ["shield", "Garantía escrita", "hasta $5.000.000"],
  ["phone", "Lo sigues en vivo", "desde el celular"],
];

const ANNOUNCEMENTS = [
  "Beneficios exclusivos reservando por esta página",
  "Reservando aquí: recogida y entrega gratis en Manizales",
  `Recubrimiento cerámico a mitad de precio: desde ${fmt(CERAMIC_PROMO.now)}`,
  "Separa tu cupo con solo el 10 %",
];

const FAQS = [
  ["¿Cómo separo mi cupo?", "Eliges el servicio, el día y la hora, y transfieres solo el 10 % por Nequi o Bre-B. Subes la foto del comprobante y te confirmamos. El resto lo pagas al recibir tu vehículo con Nequi, Daviplata, Bre-B o tarjeta."],
  ["¿Cómo funciona la tarjeta de fidelidad?", "Cada servicio que reservas por esta página suma un sello cuando te entregamos el vehículo. Con 10 sellos, tu siguiente Lavada Esencial es gratis. La ves al reservar y en tu enlace de seguimiento, sin registrarte."],
  ["¿Cuánto se demora el Tratamiento 3 en 1?", "Entre 4 y 6 horas. Descontaminamos, corregimos y sellamos la pintura, y te entregamos el vehículo el mismo día."],
  ["¿Cuánto dura el porcelanizado?", "Entre 6 y 12 meses según el uso y el cuidado. Recomendamos renovarlo cada año."],
];

// ─── Página ───────────────────────────────────────────────────────
export default function LandingV2() {
  const [cart, setCart] = useState([]);
  const [vehicle, setVehicle] = useState("car"); // car | truck | moto
  const [bookingOpen, setBookingOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [annIdx, setAnnIdx] = useState(0);
  const [toast, setToast] = useState(null);
  const [showAll, setShowAll] = useState(false);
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
    if (!h) return;
    const t = setTimeout(() => document.querySelector(h)?.scrollIntoView(), 80);
    return () => clearTimeout(t);
  }, []);

  const isTruck = vehicle === "truck";
  const priceFor = (s) => (isTruck && s.truckSurcharge ? s.price + s.truckSurcharge : s.price);
  const catalog = useMemo(
    () => SERVICES.filter((s) => s.category === (vehicle === "moto" ? "moto" : "car"))
      .sort((a, b) => Number(b.id.startsWith("recubrimiento-ceramico")) - Number(a.id.startsWith("recubrimiento-ceramico"))),
    [vehicle]
  );
  const [heroShot, setHeroShot] = useState("car");
  const HERO_SHOTS = {
    car: { before: "/antes-2.webp", after: "/despues-2.webp", alt: "Toyota Land Cruiser Prado", note: "Toyota Land Cruiser Prado" },
    moto: { before: "/motos/sucia.webp", after: "/motos/limpia.webp", alt: "Motocicleta", note: "Motocicleta · Porcelanizado" },
  };
  const shot = HERO_SHOTS[heroShot];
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
              Tu vehículo, como el día que lo estrenaste.
            </h1>
            <p className="mt-5 max-w-[34rem] text-[18px] leading-relaxed text-[#5a534b] [text-wrap:pretty]">
              Lavado, corrección de pintura, cerámico e interiores con precios publicados.
              Reservas en 1 minuto y nosotros vamos por tu vehículo.
            </p>
            {/* Franja de confianza, como las tiendas: ícono de línea, dato corto */}
            <ul className="mt-7 grid max-w-[36rem] grid-cols-3 border-y border-[#141210]/10">
              {HERO_PERKS.map(([icon, b, t]) => {
                const Icon = I[icon];
                return (
                  <li key={b} className="flex flex-col gap-1.5 border-l border-[#141210]/10 px-3 py-3.5 first:border-l-0 first:pl-0 sm:flex-row sm:items-center sm:gap-2.5 sm:px-4">
                    <Icon className="shrink-0 text-[#9A7009]" />
                    <span className="text-[13px] leading-tight text-[#5a534b] sm:text-[14px]"><strong className="block font-semibold text-[#141210]">{b}</strong>{t}</span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <a href="#precios" className={`h-14 px-7 text-[16px] ${btnDark}`}>
                Reservar ahora <I.arrow />
              </a>
              <p className="text-[14px] text-[#6b635a] sm:ml-2">Separas con solo el 10 %. El resto, al recibir tu vehículo.</p>
            </div>
            {nextSlot && (
              <p className="mt-4 flex items-center gap-2 text-[15px] font-semibold text-[#14804a]"><LiveDot /> Próximo cupo disponible: {nextSlot}</p>
            )}
            {GOOGLE_RATING && GOOGLE_REVIEW_COUNT && (
              <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 text-[15px]">
                <span className="flex text-[#E0A800]">{[0, 1, 2, 3, 4].map((i) => <I.star key={i} />)}</span>
                <strong className="tabular-nums">{GOOGLE_RATING.toLocaleString("es-CO")}</strong>
                <span className="text-[#6b635a]">· {GOOGLE_REVIEW_COUNT} reseñas en Google</span>
              </a>
            )}
          </div>
          <figure className="order-1 lg:order-2">
            <BeforeAfter key={heroShot} before={shot.before} after={shot.after} alt={shot.alt} eager hint
              className="aspect-[4/3] w-full rounded-[20px] shadow-[0_24px_60px_-24px_rgba(60,40,10,0.45)] lg:aspect-[6/5]" />
            <figcaption className="mt-3 flex items-center justify-between gap-4 text-[14px] text-[#6b635a]">
              <div role="group" aria-label="Ver trabajo en" className="inline-flex rounded-full bg-[#141210]/[0.06] p-1">
                {[["car", "Carro"], ["moto", "Moto"]].map(([k, lbl]) => (
                  <button key={k} type="button" onClick={() => { setHeroShot(k); if (cart.length === 0 && (k === "moto") !== (vehicle === "moto")) changeVehicle(k); }} aria-pressed={heroShot === k}
                    className={`h-9 min-w-[4.5rem] rounded-full px-4 text-[14px] font-semibold transition-colors ${heroShot === k ? "bg-white text-[#141210] shadow-[0_1px_3px_rgba(20,18,16,0.18)]" : "text-[#6b635a] hover:text-[#141210]"}`}>
                    {lbl}
                  </button>
                ))}
              </div>
              <span className="text-right leading-snug"><strong className="block font-semibold text-[#141210]">{shot.note}</strong>Foto real de nuestro taller</span>
            </figcaption>
          </figure>
        </section>

        {/* Beneficios exclusivos de la web: grande y visible */}
        <WebPerks cta="Elegir mi servicio" onCta={() => document.getElementById("precios")?.scrollIntoView({ behavior: "smooth" })} />

        {/* Promoción cerámico */}
        <section id="ceramico" className="scroll-mt-20 mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:pt-28">
          <div className="grid overflow-hidden rounded-[24px] bg-[#141210] text-white lg:grid-cols-[1.1fr_1fr]">
            <div className="relative min-h-[280px] lg:min-h-[460px]">
              <img src="/despues-1.webp" srcSet={srcSetOf("/despues-1.webp")} sizes="(min-width: 1024px) 55vw, 100vw" decoding="async" alt="BMW X7 con recubrimiento cerámico en el taller de Esteticar" loading="lazy"
                className="loaded absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[#141210]/30 lg:to-[#141210]" />
              <span className="absolute left-4 top-4 rounded-[4px] bg-[#D4A017] px-2.5 py-1.5 text-[13px] font-bold text-[#141210]">−50 % solo en la web</span>
            </div>
            <div className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:py-14 lg:pl-4 lg:pr-14">
              <H2 light>Recubrimiento cerámico a mitad de precio</H2>
              <p className="mt-4 max-w-md text-[17px] leading-relaxed text-white/75 [text-wrap:pretty]">
                Hasta 5 años de protección contra sol, lluvia ácida, químicos y micro-rayones, con brillo de concesionario.
                El descuento aplica reservando desde esta página.
              </p>
              <div className="mt-8">
                <p className="text-[15px] text-white/60">
                  Antes desde <span className="tabular-nums line-through decoration-[#D4A017]/80">{fmt(CERAMIC_PROMO.before)}</span>
                </p>
                <p className="mt-1 font-heading text-[44px] font-extrabold leading-none tracking-[-0.03em] tabular-nums sm:text-[52px]">
                  <span className="mr-2 align-middle text-[17px] font-semibold tracking-normal text-white/70">Desde</span>{fmt(CERAMIC_PROMO.now)}
                </p>
                <p className="mt-3 max-w-md text-[13px] leading-relaxed text-white/55">
                  El valor final depende del tipo y tamaño del vehículo; te lo confirmamos al revisar tu vehículo. Descuento válido solo para reservas hechas desde la página web.
                </p>
              </div>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:self-start">
                <button onClick={quoteCeramic} className={`h-14 w-full px-7 text-[16px] sm:w-auto ${btnGold}`}>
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
        <section id="precios" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          {/* Catálogo completo */}          <div>
            <div className="flex flex-col gap-5 border-b border-[#141210]/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <H2>Servicios y precios</H2>
                <p className="mt-3 text-[15px] text-[#5a534b]">Agrega uno o varios y agenda en un solo paso. En camioneta, +$10.000 en lavados y tratamientos.</p>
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
                    <Link to={`/servicios/${s.id}`} className="group flex min-w-0 flex-1 items-start gap-3 rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A7009] sm:gap-4">
                      <ServiceThumb s={s} w={200} className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-[12px] sm:h-20 sm:w-20" />
                      <div className="min-w-0 flex-1">
                        {(POPULAR.includes(s.id) || ceramic) && (
                          <div className="mb-1 flex flex-wrap gap-1.5">
                            {ceramic && <span className="inline-block whitespace-nowrap rounded-[4px] bg-[#D4A017] px-1.5 py-0.5 text-[12px] font-bold leading-tight text-[#141210]">−50 % web</span>}
                            {POPULAR.includes(s.id) && <span className="inline-block whitespace-nowrap py-0.5 text-[12px] font-semibold leading-tight text-[#8a650a]">Más pedido</span>}
                          </div>
                        )}
                        <p className="text-[16px] font-semibold leading-snug text-[#141210] group-hover:underline group-hover:decoration-[#D4A017] group-hover:underline-offset-4">{s.name}</p>
                        <p className="mt-1 line-clamp-2 max-w-2xl text-[14px] leading-relaxed text-[#5a534b]">{s.description}</p>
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
            <div className="mt-10 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5">
              {[
                ["/antes-3.webp", "/despues-3.webp", "Chevrolet Camaro ZL1", "Tratamiento 3 en 1 a máquina", true],
                ["/antes-1.webp", "/despues-1.webp", "BMW X7", "Recubrimiento cerámico"],
                ["/motos/sucia.webp", "/motos/limpia.webp", "Motocicleta", "Porcelanizado"],
              ].map(([b, a, car, service, featured]) => (
                <figure key={car} className={featured ? "col-span-2" : ""}>
                  <BeforeAfter before={b} after={a} alt={car} sizes={featured ? "100vw" : "50vw"}
                    className={`rounded-[16px] shadow-[0_18px_44px_-28px_rgba(60,40,10,0.55)] ${featured ? "aspect-[4/3] md:aspect-[21/9]" : "aspect-square sm:aspect-[4/3]"}`} />
                  <figcaption className="mt-2.5 flex flex-col gap-0.5 text-[13px] sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 sm:text-[15px]">
                    <strong className="font-heading text-[15px] font-bold tracking-[-0.01em] text-[#141210] sm:text-[17px]">{car}</strong>
                    <span className="text-[#6b635a] sm:text-right">{service}</span>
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
          <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
            <div className="max-w-2xl">
              <H2 light>Si algo le pasa a tu vehículo con nosotros, respondemos hasta por $5.000.000.</H2>
              <dl className="mt-10 divide-y divide-white/15 border-y border-white/15">
                {[
                  ["Por escrito", "Cobertura de hasta $5.000.000 durante todo el tiempo que tu vehículo esté en el taller."],
                  ["Desde tu celular", "Ves en qué va tu vehículo y a qué hora te lo entregamos."],
                  ["Químicos profesionales", "Importados de Estados Unidos, seguros para tu pintura."],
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

        {/* Cómo funciona: lista, no tarjetas */}
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <H2>Así reservas</H2>
          <ol className="mt-10 grid border-t border-[#141210]/10 md:grid-cols-3">
            {[
              ["Eliges", "Mira precios y agrega lo que tu vehículo necesita."],
              ["Agendas", "Escoges día y hora y separas con solo el 10 %. Lo traes tú o lo recogemos gratis en tu casa u oficina."],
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
              {GOOGLE_RATING && <span className="flex text-[#E0A800]">{[0, 1, 2, 3, 4].map((i) => <I.star key={i} width="20" height="20" />)}</span>}
              <p className="mt-3 max-w-2xl font-heading text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-[#141210] [text-wrap:balance] sm:text-[26px]">
                {GOOGLE_RATING && GOOGLE_REVIEW_COUNT
                  ? `${GOOGLE_RATING.toLocaleString("es-CO")} de 5 en ${GOOGLE_REVIEW_COUNT} reseñas de Google`
                  : "¿Todavía lo estás pensando? Lee lo que dicen nuestros clientes en Google."}
              </p>
            </div>
            <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className={`h-12 shrink-0 whitespace-nowrap px-6 text-[15px] ${btnDark}`}>
              Ver reseñas en Google <I.arrow />
            </a>
          </div>
        </section>

        {/* Preguntas frecuentes: todo visible, dos columnas */}
        <section id="preguntas" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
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
        <section id="ubicacion" className="scroll-mt-20 border-t border-[#141210]/[0.08] bg-[#EFEBE3] py-20 lg:py-24">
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
            {/* Mapa sin el recuadro de Google (se recorta) y con tarjeta propia */}
            <div className="relative h-[380px] overflow-hidden rounded-[22px] ring-1 ring-[#141210]/10 lg:h-auto lg:min-h-[460px]">
              <iframe title="Mapa de Esteticar en Manizales" loading="lazy" referrerPolicy="no-referrer-when-downgrade"
                src="https://www.google.com/maps?q=Esteticar+Manizales,+Carrera+27+%2348-26,+Manizales,+Caldas&z=17&output=embed"
                className="absolute left-0 top-[-160px] h-[calc(100%+320px)] w-full" />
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
              Recogida y entrega gratis, separas con el 10 % y sigues tu vehículo desde el celular. Solo reservando aquí.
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
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#141210]/[0.08] bg-[#F7F5F0]/95 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-md sm:hidden">
        {nextSlot && cart.length === 0 && <p className="mb-2 flex items-center justify-center gap-2 text-[13px] font-semibold text-[#14804a]"><LiveDot /> Próximo cupo: {nextSlot}</p>}
        <div className="flex gap-2">
          <button onClick={openBooking} className={`h-[58px] flex-1 flex-col !gap-0 leading-tight ${btnDark}`}>
            <span className="text-[16px] font-bold tabular-nums">Separa tu cupo con {fmt(Math.round((cart.length > 0 ? total : fromPrice) * 0.1))}</span>
            <span className="text-[12px] font-medium tabular-nums text-white/65">
              {cart.length > 0
                ? `${cart.length} ${cart.length === 1 ? "servicio" : "servicios"} · valor total ${fmt(total)}`
                : `Servicios desde ${fmt(fromPrice)} · el resto al recibirlo`}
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
