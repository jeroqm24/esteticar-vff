import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigationType } from "react-router-dom";
import { BRAND, SERVICES } from "../../lib/constants";
import { track } from "../../lib/track";
import BookingPanel from "./LazyBooking";
import PaymentLogos from "./PaymentLogos";
import HeroSlides from "./HeroSlides";
import Combos from "./Combos";
import HowTo, { Delivery } from "./HowTo";
import { I, press, btnDark, btnGold, BeforeAfter, H2, fmt, CERAMIC_PROMO, WebPerks, ServiceThumb, useNextSlot, LiveDot, srcSetOf, DirectionsButton } from "./shared";
import { IconDefs, AppIcon, ICONS, card, SectionTag } from "./appkit";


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

// Validadores de la portada: íconos con volumen (appkit.jsx)
const HERO_PERKS = [
  ["car", "Recogida gratis", "y entrega en Manizales"],
  ["shield", "Garantía escrita", "hasta $5.000.000"],
  ["live", "Míralo en vivo", "desde tu celular"],
];
const ANNOUNCEMENTS = [
  "Beneficios exclusivos reservando por esta página",
  "Reservando aquí: recogida y entrega gratis en Manizales",
  `Recubrimiento cerámico a mitad de precio: ${fmt(CERAMIC_PROMO.now)}`,
  "Separa tu cupo con solo el 10 %",
];

const FAQS = [
  ["¿Cómo separo mi cupo?", "Eliges servicio, día y hora, y transfieres el 10 % por Nequi o Bre-B. Subes el comprobante y listo. El resto lo pagas al recibir tu vehículo."],
  ["¿Cómo funciona la tarjeta de fidelidad?", "Arranca con el primer sello de regalo y cada servicio que reservas aquí suma otro. Con 10 sellos, tu siguiente Lavada Esencial es gratis. Sin registrarte."],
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
  const [toast, setToast] = useState(null);
  const [showAll, setShowAll] = useState(!!back?.showAll);
  const nextSlot = useNextSlot(2);
  const [activeSec, setActiveSec] = useState(null);

  // Resalta en el menú la sección que la persona está viendo
  useEffect(() => {
    const ids = ["combos", "precios", "ceramico", "resultados", "garantia", "ubicacion"];
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean);
    if (!els.length || !("IntersectionObserver" in window)) return;
    const seen = new Map();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => seen.set(e.target.id, e.isIntersecting));
      setActiveSec(ids.find((id) => seen.get(id)) || null);
    }, { rootMargin: "-45% 0px -50% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const key = "ev_sid";
    let sid = sessionStorage.getItem(key);
    if (!sid) { sid = `w_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`; sessionStorage.setItem(key, sid); }
    // La visita se registra cuando el teléfono queda libre, sin frenar la primera pintura
    const ref = document.referrer || "direct";
    const go = () => import("../../lib/supabase").then(({ supabase }) => supabase.from("page_views").insert({ session_id: sid, referrer: ref })).catch(() => {});
    if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 2000);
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
      const t = setTimeout(() => window.scrollTo({ top: back.y, left: 0, behavior: "instant" }), 60);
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
    () => SERVICES.filter((s) => s.category === (vehicle === "moto" ? "moto" : "car") && !s.combo)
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
    const price = service.cotizacion ? 0 : priceFor(service);
    if (!inCart(service.id)) track("AddToCart", { content_name: service.name, value: price, content_ids: [service.id] });
    setCart((prev) => (prev.some((s) => s.id === service.id) ? prev : [...prev, { ...service, price, priceDisplay: service.cotizacion ? "Precio por confirmar" : fmt(price) }]));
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

  // Menú limpio tipo app de domicilios: solo texto, la oferta con su etiqueta dorada
  const navLinks = [
    ["Combos", "#combos"],
    ["Precios", "#precios"],
    ["Cerámico", "#ceramico", "−50\u00a0%"],
    ["Resultados", "#resultados"],
    ["Garantía", "#garantia"],
    ["Ubicación", "#ubicacion"],
  ];
  const offerTag = (t) => (
    <span className="rounded-[6px] bg-[#D4A017] px-1.5 py-[3px] text-[11px] font-bold leading-none tabular-nums text-[#141210]">{t}</span>
  );

  return (
    <div className="min-h-screen bg-white font-body text-[#2b2723] antialiased">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:font-semibold">
        Saltar al contenido
      </a>

      {/* Barra de anuncios */}
      <AnnouncementBar />

      {/* Encabezado */}
      <header className="sticky top-0 z-40 border-b border-[#141210]/[0.07] bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#" aria-label="Esteticar, inicio" className="flex items-center">
            <img src="/logo-hero.webp" alt="Esteticar" width="504" height="160" className="h-10 w-auto sm:h-9" />
          </a>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Principal">
            {navLinks.map(([l, h, tag]) => {
              const on = activeSec === h.slice(1);
              return (
                <a key={h} href={h} aria-current={on ? "location" : undefined}
                  className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-[15px] font-semibold tracking-[-0.01em] transition-colors duration-200 ease-out active:scale-[0.97] ${on ? "bg-[#141210]/[0.07] text-[#141210]" : "text-[#5a534b] hover:bg-[#141210]/[0.04] hover:text-[#141210]"}`}>
                  {l}{tag && offerTag(tag)}
                </a>
              );
            })}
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
          <nav className="border-t border-[#141210]/[0.07] bg-white px-2 pb-3 pt-1 lg:hidden" aria-label="Menú móvil">
            <ul className="divide-y divide-[#141210]/[0.06]">
              {navLinks.map(([l, h, tag]) => (
                <li key={h}>
                  <a href={h} onClick={() => setMenuOpen(false)}
                    className="flex h-14 items-center justify-between rounded-[12px] px-3 text-[16px] font-semibold text-[#141210] active:bg-[#141210]/[0.05]">
                    <span className="flex items-center gap-2">{l}{tag && offerTag(tag)}</span>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-[#141210]/35" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      <main id="contenido">
        {/* Hero */}
        <section className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-5 px-4 pb-8 pt-4 sm:gap-10 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pb-16 lg:pt-14">
          <div className="order-2 lg:order-1">
            <p className="text-[14px] font-semibold text-[#8a650a]">Detailing en Manizales</p>
            <h1 className="mt-1.5 font-heading text-[31px] font-extrabold leading-[1.04] sm:mt-4 tracking-[-0.035em] text-[#141210] [text-wrap:balance] sm:text-[56px] lg:text-[62px]">
              Tu vehículo, como el día que lo estrenaste.
            </h1>
            <p className="mt-2.5 max-w-[34rem] text-[16px] sm:mt-5 sm:text-[18px] leading-relaxed text-[#5a534b] [text-wrap:pretty]">
              Lavado, pintura, cerámico e interiores. Reservas en 1 minuto y vamos por él.
            </p>
            <IconDefs />
            <ul className="mt-4 grid max-w-[36rem] grid-cols-3 divide-x divide-[#141210]/[0.07] rounded-[20px] bg-white py-3 sm:mt-8 sm:rounded-[24px] sm:py-5 ring-1 ring-[#141210]/[0.06] shadow-[0_18px_40px_-28px_rgba(90,60,10,0.45)]">
              {HERO_PERKS.map(([icon, title, detail]) => (
                <li key={title} className="flex flex-col items-center gap-1.5 px-1.5 text-center sm:gap-3 sm:px-3">
                  <AppIcon name={icon} size="sm" />
                  <p className="text-[12.5px] leading-snug text-[#6b635a] sm:text-[14px]">
                    <strong className="block text-[13px] font-semibold text-[#141210] sm:text-[15px]">{title}</strong>{detail}
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-8 hidden gap-3 sm:flex sm:items-center">
              <a href="#precios" className={`h-14 px-7 text-[16px] ${btnDark}`}>
                Reservar ahora <I.arrow />
              </a>
              <p className="text-[14px] text-[#6b635a] sm:ml-2">Separas con el 10 %.</p>
            </div>
            {nextSlot && (
              <p className="mt-4 hidden items-center gap-2 text-[15px] font-semibold text-[#14804a] sm:flex"><LiveDot /> Próximo cupo: {nextSlot}</p>
            )}
            {GOOGLE_RATING && GOOGLE_REVIEW_COUNT && (
              <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 text-[15px]">
                <span className="flex text-[#E0A800]">{[0, 1, 2, 3, 4].map((i) => <I.star key={i} />)}</span>
                <strong className="tabular-nums">{GOOGLE_RATING.toLocaleString("es-CO")}</strong>
                <span className="text-[#6b635a]">· {GOOGLE_REVIEW_COUNT} reseñas en Google</span>
              </a>
            )}
          </div>
          {/* Portada deslizable: tarjeta de fidelidad web + foto del taller */}
          <HeroSlides />
        </section>

        {/* Así de fácil reservas: justo después de la portada */}
        <HowTo />

        {/* Combos estilo cine: oferta solo en la web */}
        <Combos vehicle={vehicle} onVehicle={changeVehicle} priceFor={priceFor} inCart={inCart}
          onWant={(c) => add(c, { open: true })} onDetails={rememberSpot} />

        {/* Beneficios exclusivos de la web: grande y visible */}
        <WebPerks cta="Elegir mi servicio" onCta={() => document.getElementById("precios")?.scrollIntoView({ behavior: "smooth" })} />

        {/* Promoción cerámico: banner de promo estilo app */}
        <section id="ceramico" className="scroll-mt-20 mx-auto max-w-7xl px-4 pt-9 sm:px-6 lg:pt-20">
          <div className="grid grid-cols-1 items-center gap-2 overflow-hidden rounded-[28px] bg-[radial-gradient(120%_90%_at_85%_10%,#FFF9EA_0%,#F3E2B8_100%)] p-3 ring-1 ring-[#D4A017]/20 shadow-[0_24px_50px_-30px_rgba(107,74,8,0.55)] lg:grid-cols-[1.1fr_1fr] lg:gap-10 lg:p-4">
            <div className="relative min-h-[170px] overflow-hidden rounded-[22px] lg:min-h-[440px]">
              <img src="/despues-1.webp" srcSet={srcSetOf("/despues-1.webp")} sizes="(min-width: 1024px) 55vw, 100vw" decoding="async" alt="BMW X7 con recubrimiento cerámico en el taller de Esteticar" loading="lazy"
                className="loaded absolute inset-0 h-full w-full object-cover" />
              <span className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-[12px] bg-white py-1.5 pl-1.5 pr-3 text-[13px] font-bold text-[#141210] shadow-[0_10px_24px_-10px_rgba(20,14,6,0.5)]">
                <span className="grid h-7 w-7 place-items-center rounded-[9px] bg-gradient-to-b from-[#FFF9EA] to-[#F3E2B8]"><svg width="20" height="20" viewBox="0 0 32 32" aria-hidden="true">{ICONS.tag}</svg></span>
                −50 % solo en la web
              </span>
            </div>
            <div className="px-2 pb-3 pt-3 lg:py-8 lg:pl-0 lg:pr-10">
              <SectionTag tone="gold" icon="tag" className="mb-3 bg-white">Promoción web</SectionTag>
              <H2>Recubrimiento cerámico a mitad de precio</H2>
              <p className="mt-2 max-w-md text-[15px] leading-relaxed lg:mt-3 lg:text-[17px] text-[#5a534b] [text-wrap:pretty]">
                Hasta 5 años de protección y brillo de concesionario.
              </p>
              <ul className={`mt-3 divide-y divide-[#141210]/[0.07] px-4 lg:mt-6 lg:px-5 ${card}`}>
                {[["Carro", CERAMIC_PROMO.now, CERAMIC_PROMO.before], ["Camioneta", CERAMIC_PROMO.truckNow, CERAMIC_PROMO.truckBefore]].map(([label, now, before]) => (
                  <li key={label} className="flex items-center justify-between gap-3 py-2.5 lg:py-4">
                    <span className="text-[16px] font-semibold text-[#141210]">{label}</span>
                    <span className="text-right">
                      <span className="mr-1.5 inline text-[13px] max-[389px]:mr-0 max-[389px]:block sm:mr-2 tabular-nums text-[#756d63] line-through decoration-[#D4A017] sm:text-[14px]">{fmt(before)}</span>
                      <span className="font-heading text-[19px] font-extrabold leading-none tracking-[-0.03em] text-[#141210] tabular-nums sm:text-[34px]">{fmt(now)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[13px] leading-relaxed text-[#857d73]">Precio fijo, sin sorpresas. Solo reservando en la web.</p>
              <div className="mt-3 flex gap-2 sm:items-center lg:mt-6 lg:gap-3">
                <button onClick={quoteCeramic} className={`h-12 min-w-0 flex-1 px-4 text-[15px] sm:h-14 sm:flex-none sm:px-7 sm:text-[16px] ${btnDark}`}>
                  <span className="sm:hidden">Reservar</span><span className="hidden sm:inline">Reservar con descuento</span> <I.arrow />
                </button>
                <Link to={vehicle === "moto" ? "/servicios/recubrimiento-ceramico-moto" : "/servicios/recubrimiento-ceramico"}
                  className={`inline-flex h-12 items-center justify-center gap-1.5 rounded-full bg-white px-5 text-[15px] font-semibold sm:h-14 sm:px-6 sm:text-[16px] text-[#141210] shadow-[0_10px_24px_-16px_rgba(60,40,10,0.5)] ring-1 ring-[#141210]/[0.08] hover:ring-[#141210]/25 ${press}`}>
                  Ver detalles <I.chevron />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Lo más pedido: composición asimétrica */}
        <section id="precios" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-9 sm:px-6 lg:py-20">
          {/* Catálogo completo */}          <div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-5">
              <div>
                <SectionTag tone="ink" icon="list" className="mb-3 !hidden sm:!inline-flex">Catálogo</SectionTag>
                <H2>Servicios y precios</H2>
                <p className="mt-1.5 text-[15px] text-[#5a534b] sm:mt-3">Agrega uno o varios. Elige tu vehículo y ves el precio exacto.</p>
              </div>
              <div role="tablist" aria-label="Tipo de vehículo" className="flex rounded-full bg-[#E6E1D7] p-1 max-sm:[&>button]:flex-1 sm:inline-flex sm:self-start">
                {[["car", "Carro"], ["truck", "Camioneta"], ["moto", "Moto"]].map(([id, label]) => (
                  <button key={id} role="tab" aria-selected={vehicle === id} onClick={() => changeVehicle(id)}
                    className={`h-10 rounded-full px-4 text-[14px] font-semibold transition-colors ${vehicle === id ? "bg-white text-[#141210] shadow-[0_1px_3px_rgba(60,40,10,0.15)]" : "text-[#5a534b] hover:text-[#141210]"}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {/* Celular: filas compactas, foto a la derecha con el botón de agregar encima */}
            <ul className="mt-2 divide-y divide-[#141210]/[0.08] sm:hidden">
              {(showAll ? catalog : catalog.slice(0, 8)).map((s) => (
                <ServiceRow key={s.id} s={s} price={priceFor(s)} added={inCart(s.id)} ceramic={isCeramic(s)} popular={POPULAR.includes(s.id)}
                  onToggle={() => (inCart(s.id) ? remove(s.id) : add(s))} onDetails={rememberSpot} />
              ))}
            </ul>
            <ul className="mt-6 hidden grid-cols-[minmax(0,1fr)] gap-3 sm:grid">
              {(showAll ? catalog : catalog.slice(0, 5)).map((s) => {
                const added = inCart(s.id);
                const ceramic = isCeramic(s);
                return (
                  <li key={s.id} className={`flex items-center gap-3 p-3 sm:gap-4 sm:p-4 ${card}`}>
                    <Link to={`/servicios/${s.id}`} onClick={rememberSpot} className="group flex min-w-0 flex-1 items-start gap-3 rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A7009] sm:gap-4">
                      <ServiceThumb s={s} w={200} className="h-16 w-16 shrink-0 overflow-hidden rounded-[14px] min-[400px]:h-[76px] min-[400px]:w-[76px] sm:h-24 sm:w-24 sm:rounded-[16px]" />
                      <div className="min-w-0 flex-1">
                        {(POPULAR.includes(s.id) || ceramic) && (
                          <div className="mb-1 flex flex-wrap gap-1.5">
                            {ceramic && <span className="inline-block whitespace-nowrap rounded-[4px] bg-[#D4A017] px-1.5 py-0.5 text-[12px] font-bold leading-tight text-[#141210]">−50 % web</span>}
                            {POPULAR.includes(s.id) && <span className="inline-block whitespace-nowrap py-0.5 text-[12px] font-semibold leading-tight text-[#8a650a]">Más pedido</span>}
                          </div>
                        )}
                        <p className="text-[16px] font-semibold leading-snug text-[#141210] group-hover:underline group-hover:decoration-[#D4A017] group-hover:underline-offset-4">{s.name}</p>
                        <p className="mt-1 line-clamp-1 max-w-2xl text-[14px] leading-relaxed text-[#5a534b] sm:line-clamp-2">{s.description}</p>
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-1 text-[13px] font-semibold text-[#8a650a]">
                          <span className="font-normal text-[#857d73]">{s.time} ·</span> <span className="inline-flex items-center gap-1 whitespace-nowrap">Ver detalles <I.chevron width="14" height="14" className="transition-transform group-hover:translate-x-0.5" /></span>
                        </p>
                      </div>
                    </Link>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      {ceramic ? (
                        <p className="text-right leading-tight">
                          <span className="block text-[12px] text-[#857d73] line-through tabular-nums">{fmt(priceFor(s) * 2)}</span>
                          <span className="text-[16px] font-bold tabular-nums text-[#141210]">{fmt(priceFor(s))}</span>
                        </p>
                      ) : (
                        <p className="text-[16px] font-bold tabular-nums text-[#141210]">{s.cotizacion ? "A cotizar" : fmt(priceFor(s))}</p>
                      )}
                      {!s.cotizacion && (
                        <p className="-mt-1 text-right text-[12px] font-bold leading-tight tabular-nums text-[#8a650a]">
                          <span className="font-medium text-[#6b635a]">Separas con</span> <span className="block min-[420px]:inline">{fmt(Math.round(priceFor(s) * 0.1))}</span>
                        </p>
                      )}
                      <button onClick={() => (added ? remove(s.id) : add(s))}
                        aria-label={added ? `Quitar ${s.name}` : s.cotizacion ? `Cotizar ${s.name}` : `Agregar ${s.name}`}
                        className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold ${press} ${added
                          ? "bg-[#141210] text-white"
                          : "bg-[#F7F5F0] text-[#141210] ring-1 ring-[#141210]/10 hover:ring-[#141210]/30"}`}>
                        {added ? <><I.check /> Agregado</> : s.cotizacion ? "Cotizar" : <><I.plus /> Agregar</>}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {catalog.length > 5 && (
              <button onClick={() => setShowAll((v) => !v)}
                className={`${catalog.length <= 8 ? "max-sm:hidden " : ""}mt-3 h-12 w-full rounded-full bg-white sm:mt-4 text-[15px] font-semibold text-[#141210] shadow-[0_10px_24px_-18px_rgba(60,40,10,0.5)] ring-1 ring-[#141210]/10 hover:ring-[#141210]/30 ${press}`}>
                {showAll ? "Ver menos" : `Ver los ${catalog.length} servicios`}
              </button>
            )}
          </div>
        </section>

        {/* Resultados: una grande y dos apiladas */}
        <section id="resultados" className="scroll-mt-20 border-t border-[#141210]/[0.08] bg-[#F7F5F0] py-9 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <SectionTag tone="ink" icon="camera" className="mb-3 bg-white">Resultados reales</SectionTag>
                <H2>Mismo taller. Otro vehículo.</H2>
                <p className="mt-1.5 max-w-xl text-[15px] text-[#5a534b] lg:mt-3 lg:text-[17px]">Fotos reales, sin filtros. Arrastra para ver el cambio.</p>
              </div>
              <a href={BRAND.instagramUrl} target="_blank" rel="noopener noreferrer"
                className={`inline-flex h-12 shrink-0 items-center gap-3 self-start whitespace-nowrap rounded-[16px] bg-white pl-2 pr-4 text-[15px] font-semibold text-[#141210] shadow-[0_10px_24px_-16px_rgba(60,40,10,0.5)] ring-1 ring-[#141210]/[0.08] hover:ring-[#141210]/25 sm:self-auto ${press}`}>
                <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-[10px] bg-[radial-gradient(circle_at_30%_107%,#fdf497_0%,#fdf497_5%,#fd5949_45%,#d6249f_60%,#285AEB_90%)]">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2"><rect x="3" y="3" width="18" height="18" rx="5.5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.4" cy="6.6" r="1.2" fill="#fff" stroke="none" /></svg>
                </span>
                Más trabajos en Instagram
              </a>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-y-3 md:grid-cols-2 lg:mt-10 md:gap-x-5">
              {[
                ["/antes-2.webp", "/despues-2.webp", "Toyota Land Cruiser Prado", "Lavado y descontaminación"],
                ["/motos/sucia.webp", "/motos/limpia.webp", "Motocicleta", "Porcelanizado"],
              ].map(([b, a, car, service]) => (
                <figure key={car} className={`p-2.5 ${card}`}>
                  <BeforeAfter before={b} after={a} alt={car} sizes="(min-width: 768px) 50vw, 100vw"
                    className="aspect-[16/10] rounded-[16px] md:aspect-[4/3]" />
                  <figcaption className="flex items-baseline justify-between gap-4 px-2 pb-0.5 pt-2.5 text-[14px] sm:pb-1.5 sm:pt-3 sm:text-[15px]">
                    <strong className="font-heading text-[16px] font-bold tracking-[-0.01em] text-[#141210] sm:text-[17px]">{car}</strong>
                    {service && <span className="text-right text-[#6b635a]">{service}</span>}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Garantía: tarjetas con íconos y foto con tarjeta flotante */}
        <section id="garantia" className="scroll-mt-20 bg-[#EFF8F2] py-9 lg:py-20">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:items-center lg:gap-14">
            <div>
              <SectionTag tone="green" icon="shield" className="bg-white">Garantía escrita</SectionTag>
              <H2 className="mt-3">Si algo le pasa a tu vehículo con nosotros, respondemos hasta por $5.000.000.</H2>
              <ul className="mt-5 grid gap-2 lg:mt-8 lg:gap-3">
                {[
                  ["doc", "Por escrito", "Todo el tiempo que tu vehículo esté con nosotros."],
                  ["live", "Desde tu celular", "Ves en qué va y a qué hora te lo entregamos."],
                  ["spray", "Químicos profesionales", "Importados de EE. UU., seguros para tu pintura."],
                ].map(([icon, t, d]) => (
                  <li key={t} className={`flex items-center gap-3 p-3 lg:gap-4 lg:p-4 ${card}`}>
                    <AppIcon name={icon} size="sm" />
                    <div className="min-w-0">
                      <p className="text-[16px] font-semibold text-[#141210] sm:text-[17px]">{t}</p>
                      <p className="mt-0.5 text-[14px] leading-relaxed text-[#5a534b] sm:text-[15px]">{d}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <figure className="relative hidden overflow-hidden rounded-[24px] lg:block shadow-[0_30px_60px_-34px_rgba(20,14,6,0.6)]">
              <img src="https://images.unsplash.com/photo-1658244500543-47f32dc51dc2?w=1200&q=70&auto=format&fit=crop" alt="Pulido de un carro con máquina rotativa" loading="lazy" decoding="async"
                className="loaded aspect-[4/3] w-full -scale-x-100 object-cover lg:aspect-[5/6]" />
              <figcaption className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-[18px] bg-white p-3 shadow-[0_12px_30px_-12px_rgba(20,14,6,0.45)] sm:inset-x-auto sm:left-4 sm:bottom-4">
                <AppIcon name="shield" size="sm" />
                <div className="pr-2">
                  <p className="font-heading text-[19px] font-extrabold leading-tight tracking-[-0.02em] text-[#141210] tabular-nums">$5.000.000</p>
                  <p className="text-[13px] text-[#5a534b]">de respaldo, por escrito</p>
                </div>
              </figcaption>
            </figure>
          </div>
        </section>

        {/* Reseñas: al perfil real */}
        <section className="bg-[#F7F5F0] px-4 py-6 sm:px-6 lg:py-14">
          <div className={`mx-auto flex max-w-7xl flex-col items-stretch gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-7 ${card}`}>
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
              className={`h-12 shrink-0 justify-center whitespace-nowrap rounded-full border border-[#141210]/20 px-6 text-[15px] font-semibold text-[#141210] hover:border-[#141210]/60 inline-flex items-center gap-2 ${press}`}>
              Ver reseñas en Google <I.arrow />
            </a>
          </div>
        </section>

        {/* Preguntas frecuentes: todo visible, dos columnas */}
        <section id="preguntas" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-9 sm:px-6 lg:py-20">
          <SectionTag tone="ink" icon="help" className="mb-3 !hidden sm:!inline-flex">Ayuda</SectionTag>
          <H2>Preguntas frecuentes</H2>
          <div className="mt-4 grid max-w-3xl gap-2 lg:mt-8 lg:gap-3">
            {FAQS.map(([q, a]) => (
              <details key={q} className={`group px-4 lg:px-5 ${card}`}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-2.5 text-[16px] font-semibold lg:py-4 lg:text-[17px] text-[#141210] [&::-webkit-details-marker]:hidden">
                  {q}
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#FFF9EA] to-[#F3E2B8] text-[#141210] ring-1 ring-[#D4A017]/25 transition-transform duration-200 group-open:rotate-45"><I.plus /></span>
                </summary>
                <p className="pb-5 pr-10 text-[15px] leading-relaxed text-[#5a534b] [text-wrap:pretty]">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Ubicación */}
        <section id="ubicacion" className="scroll-mt-20 bg-[linear-gradient(180deg,#F1F6FC_0%,#E3EDF9_100%)] py-9 lg:py-20">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 sm:px-6 lg:grid-cols-[1fr_1.2fr] lg:gap-10">
            <div>
              <SectionTag tone="blue" icon="pin" className="bg-white">Te esperamos</SectionTag>
              <H2 className="mt-3"><span className="whitespace-nowrap">Carrera 27 #48-26,</span> Manizales</H2>
              <p className="mt-3 text-[16px] text-[#5a534b]">Cerca al Hospital Universitario de Caldas. O no vengas: pasamos por tu vehículo gratis.</p>
              <dl className="mt-5 grid gap-2.5 text-[16px] lg:mt-8 lg:gap-3">
                <div className={`flex items-start gap-4 p-4 ${card}`}>
                  <AppIcon name="clock" size="sm" />
                  <div><dt className="font-semibold text-[#141210]">Horario</dt><dd className="mt-0.5 text-[15px] text-[#5a534b]">Lunes a viernes, 8:00 a.m. a 5:00 p.m. Sábados, 8:00 a.m. a 2:00 p.m.</dd></div>
                </div>
                <div className={`flex items-start gap-4 p-4 ${card}`}>
                  <AppIcon name="wallet" size="sm" />
                  <div className="min-w-0 flex-1"><dt className="font-semibold text-[#141210]">Formas de pago</dt>
                    <dd className="mt-3"><PaymentLogos /></dd>
                  </div>
                </div>
              </dl>
              <div className="mt-5 flex flex-wrap gap-2.5 lg:mt-8 lg:gap-3">
                <a href={WAZE_URL} target="_blank" rel="noopener noreferrer" className={`h-12 px-6 text-[15px] ${btnDark}`}>Abrir en Waze <I.arrow /></a>
                <a href={MAPS_URL} target="_blank" rel="noopener noreferrer"
                  className={`inline-flex h-12 items-center rounded-full bg-white px-6 text-[15px] font-semibold text-[#141210] shadow-[0_10px_24px_-16px_rgba(60,40,10,0.5)] ring-1 ring-[#141210]/[0.08] hover:ring-[#141210]/25 ${press}`}>Google Maps</a>
              </div>
            </div>
            {/* Mapa: alto fijo (Google lo dibuja mal si arranca con tamaño variable) y la dirección debajo, sin taparlo */}
            <div className="flex flex-col overflow-hidden rounded-[24px] bg-white ring-1 ring-[#234b78]/10 shadow-[0_24px_50px_-30px_rgba(20,40,80,0.45)]">
              <LazyMap />
              <div className="flex items-center gap-3 p-4">
                <AppIcon name="pin" size="sm" />
                <div className="min-w-0">
                  <p className="font-heading text-[16px] font-extrabold text-[#141210]">Esteticar</p>
                  <p className="text-[14px] text-[#5a534b]">Cra. 27 #48-26, Manizales</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Cierre: tarjeta estilo app con el dibujo de "vamos por él" */}
        <section className="px-4 py-9 sm:px-6 lg:py-20">
          <div className="mx-auto grid max-w-7xl items-center gap-6 overflow-hidden rounded-[24px] bg-[radial-gradient(120%_90%_at_85%_10%,#FFF9EA_0%,#F3E2B8_100%)] p-5 ring-1 ring-[#D4A017]/20 shadow-[0_24px_50px_-30px_rgba(107,74,8,0.55)] sm:p-10 lg:grid-cols-[1.15fr_1fr] lg:p-12">
            <div>
              <h2 className="max-w-3xl font-heading text-[27px] font-extrabold leading-[1.06] tracking-[-0.03em] text-[#141210] [text-wrap:balance] sm:text-[50px]">
                Agenda hoy y recíbelo impecable.
              </h2>
              <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[#5a534b] sm:mt-4 sm:text-[17px]">Vamos por él gratis y separas con el 10&nbsp;%.</p>
              <a href="#precios" className={`mt-4 h-12 w-full px-8 text-[16px] sm:mt-8 sm:h-14 sm:w-auto ${btnDark}`}>Reservar ahora <I.arrow /></a>
            </div>
            <div className="hidden aspect-[4/3] overflow-hidden rounded-[22px] sm:block shadow-[0_18px_40px_-26px_rgba(107,74,8,0.6)]"><Delivery p="c3" /></div>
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
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#141210]/[0.08] bg-white px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5 sm:hidden">
        {nextSlot && cart.length === 0 && <p className="mb-2 flex items-center justify-center gap-2 text-[13px] font-semibold text-[#14804a]"><LiveDot /> Próximo cupo: {nextSlot}</p>}
        <div className="flex gap-2">
          <DirectionsButton onPick={(app) => track("FindLocation", { app })} />
          <button onClick={openBooking} className={`h-[58px] min-w-0 flex-1 flex-col !gap-0 leading-tight shadow-[0_12px_26px_-12px_rgba(154,112,9,0.7)] ${btnGold}`}>
            <span className="text-[15px] font-bold tabular-nums min-[380px]:text-[16px]">Separa tu cupo con el 10 %</span>
            <span className="text-[12px] font-medium tabular-nums text-[#141210]/70">
              {cart.length > 0
                ? `Hoy pagas ${fmt(Math.round(total * 0.1))} de ${fmt(total)}`
                : <>Desde {fmt(Math.round(fromPrice * 0.1))}<span className="hidden min-[375px]:inline"> · el resto al recibirlo</span></>}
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

// Fila del catálogo en el celular
function ServiceRow({ s, price, added, ceramic, popular, onToggle, onDetails }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <Link to={`/servicios/${s.id}`} onClick={onDetails} className="min-w-0 flex-1" aria-label={`${s.name}: ver detalles`}>
        <p className="text-[16px] font-semibold leading-snug text-[#141210]">{s.name}</p>
        <p className="mt-0.5 line-clamp-1 text-[14px] text-[#5a534b]">{s.description}</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
          <span className="text-[16px] font-bold tabular-nums text-[#141210]">{s.cotizacion ? "A cotizar" : fmt(price)}</span>
          {ceramic && !s.cotizacion && <span className="text-[13px] tabular-nums text-[#756d63] line-through">{fmt(price * 2)}</span>}
          {ceramic && !s.cotizacion && <span className="rounded-[5px] bg-[#D4A017] px-1.5 py-0.5 text-[12px] font-bold leading-tight text-[#141210]">−50 % web</span>}
          {popular && <span className="text-[13px] font-semibold text-[#8a650a]">Más pedido</span>}
        </p>
        <p className="mt-0.5 text-[13px] tabular-nums text-[#756d63]">{!s.cotizacion && <>Separas con <strong className="font-semibold text-[#8a650a]">{fmt(Math.round(price * 0.1))}</strong> · </>}{s.time}</p>
      </Link>
      <div className="relative h-[96px] w-[96px] shrink-0">
        <Link to={`/servicios/${s.id}`} onClick={onDetails} tabIndex={-1} aria-hidden="true"><ServiceThumb s={s} w={300} className="h-[96px] w-[96px] overflow-hidden rounded-[16px]" /></Link>
        <button type="button" onClick={onToggle} aria-pressed={added} aria-label={added ? `Quitar ${s.name}` : s.cotizacion ? `Cotizar ${s.name}` : `Agregar ${s.name}`}
          className={`absolute -bottom-1.5 -right-1.5 grid h-11 w-11 place-items-center rounded-full shadow-[0_6px_16px_-4px_rgba(20,14,6,0.45)] ring-[3px] ring-white ${press} ${added ? "bg-[#141210] text-[#F1CF6A]" : "bg-[#E5B323] text-[#141210]"}`}>
          {added ? <I.check width="20" height="20" /> : <I.plus width="20" height="20" />}
        </button>
      </div>
    </li>
  );
}

// Anuncio rotativo aparte: cambiar el texto cada 5 s no vuelve a dibujar toda la página
function AnnouncementBar() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) setI((n) => (n + 1) % ANNOUNCEMENTS.length); }, 5000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="bg-[#141210] text-[#efe9df]">
      <p key={i} className="mx-auto max-w-7xl px-4 py-2.5 text-center text-[13px] font-medium animate-fade-in">{ANNOUNCEMENTS[i]}</p>
    </div>
  );
}

// Mapa de Google: pesa mucho, así que se carga solo cuando el cliente se acerca a esa parte.
// El alto es fijo desde el inicio (si arranca con otro tamaño, Google lo dibuja pequeño).
function LazyMap() {
  const ref = React.useRef(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || show) return;
    if (!("IntersectionObserver" in window)) { setShow(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setShow(true); io.disconnect(); } }, { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [show]);
  return (
    <div ref={ref} className="h-[240px] w-full bg-[#E9EEF4] sm:h-[380px] lg:h-[400px]">
      {show && (
        <iframe title="Mapa de Esteticar en Manizales" width="100%" height="100%" referrerPolicy="no-referrer-when-downgrade"
          src="https://www.google.com/maps?q=Esteticar+Manizales,+Carrera+27+%2348-26,+Manizales,+Caldas&z=16&output=embed"
          className="block h-full w-full border-0" />
      )}
    </div>
  );
}
