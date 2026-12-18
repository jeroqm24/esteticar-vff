import React, { useEffect, useRef, useState } from "react";
import { addDays, fmtDate, fmtHour, hourOf, nowBogota } from "../../lib/agenda";

// Piezas de diseño compartidas por la página principal y las páginas de cada servicio.
export const fmt = (n) => "$" + Number(n || 0).toLocaleString("es-CO");
export const CERAMIC_PROMO = { now: 1400000, before: 2800000 };

// Versión liviana (900 px) de las fotos del taller: el celular descarga un tercio.
export const srcSetOf = (src) => (/\.webp$/.test(src) ? `${src.replace(/\.webp$/, "-900.webp")} 900w, ${src} 1400w` : undefined);

// Próximo cupo real de la agenda (el mismo que verá al reservar). null mientras carga o si falla.
export function useNextSlot(hours = 2) {
  const [slot, setSlot] = useState(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/appointments?action=availability&hours=${Math.max(1, Math.min(9, hours))}&days=14`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const day = j?.days?.find((d) => d.slots?.some((x) => x.free > 0));
        const s = day?.slots.find((x) => x.free > 0);
        if (alive && day && s) setSlot({ date: day.date, hour: hourOf(s.time) ?? 8 });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [hours]);
  if (!slot) return null;
  const today = nowBogota().date;
  const day = slot.date === today ? "Hoy" : slot.date === addDays(today, 1) ? "Mañana" : fmtDate(slot.date).replace(/^\w/, (c) => c.toUpperCase());
  return `${day}, ${fmtHour(slot.hour)}`;
}

// Punto verde fijo (sin parpadeo) para el cupo disponible
export const LiveDot = () => <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#1FAF55] shadow-[0_0_0_3px_rgba(31,175,85,0.18)]" />;

// Fotos reales del taller por tipo de servicio: [antes, después, pie de foto]
export const PHOTOS = {
  ceramic: ["/antes-1.webp", "/despues-1.webp", "BMW X7 · recubrimiento cerámico"],
  paint: ["/antes-3.webp", "/despues-3.webp", "Chevrolet Camaro ZL1 · tratamiento 3 en 1 a máquina"],
  car: ["/antes-2.webp", "/despues-2.webp", "Toyota Land Cruiser Prado"],
  moto: ["/motos/sucia.webp", "/motos/limpia.webp", "Motocicleta · porcelanizado"],
};
const PHOTO_OF = {
  "recubrimiento-ceramico": "ceramic", "tratamiento-3en1-maquina": "paint", "tratamiento-3en1-manual": "paint",
  "brillado-maquina": "paint", "porcelanizado": "paint",
};
// Foto de referencia (Unsplash, licencia libre) distinta para cada servicio: miniaturas y tarjetas.
// Las fotos reales del taller se usan en el antes/después de cada página.
const UNSPLASH = {
  "lavada-esencial-carro": "1694678505383-676d78ea3b96",
  "tratamiento-3en1-manual": "1694678505383-676d78ea3b96",
  "tratamiento-3en1-maquina": "1780558852670-3f49298ecc1f",
  "brillado-maquina": "1658244546876-d82cbf1a1c9e",
  "mantenimiento-interior-cojineria": "1771491237225-01931a752f58",
  "mantenimiento-interior-alfombrado": "1771491237218-cbd4a707497e",
  "lavado-chasis": "1764869427587-fe1fa24e8663",
  "lavado-techo": "1732357624591-f2137085659b",
  "lavado-cojineria": "1610647752706-3bb12232b3ab",
  "descontaminacion-vidrios": "1773118071774-2efdc23daf65",
  "restauracion-farolas": "1652898072202-5084dc85b850",
  "limpieza-motor": "1771340742493-52fbd5476ccb",
  "porcelanizado": "1761934658038-d0e6792378b1",
  "recubrimiento-ceramico": "1708805282706-f44730b7e527",
  "lavada-esencial-moto": "1775799802568-049d6b4e5244",
  "tratamiento-3en1-manual-moto": "1578066992363-475c6758174d",
  "tratamiento-3en1-maquina-moto": "1636761358756-ef34b4ef036a",
  "brillado-tanque-moto": "1775899367747-968ac8ce82a7",
  "brillado-farolas-moto": "1776344534811-e4ae3931158d",
  "descontaminacion-tuberia": "1786011625634-872c2772b79b",
  "porcelanizado-moto": "1599409739022-a1919f481cb8",
  "recubrimiento-ceramico-moto": "1570716767971-97931a502269",
};
const unsplash = (id, w) => `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;
export const thumbOf = (s, w = 400) => {
  const id = UNSPLASH[s?.id];
  return id ? unsplash(id, w) : photoOf(s)[1];
};

// Servicios con varias etapas: una foto por etapa, en un solo collage.
const PROCESS = {
  "tratamiento-3en1-maquina": [
    ["Descontamina", "1520340356584-f9917d1eea6f", "Lavamos y descontaminamos la pintura: sale el hierro, la brea y la suciedad pegada."],
    ["Corrige", "1780558852670-3f49298ecc1f", "Pulidora orbital de doble acción: quitamos swirls y micro-rayones."],
    ["Sella", "1761934657948-708146148588", "Sellado protector final para que el brillo dure."],
  ],
  "tratamiento-3en1-manual": [
    ["Descontamina", "1652987086659-2662433aed85", "Descontaminamos la pintura a mano, panel por panel."],
    ["Corrige", "1527581849771-416a9d62308e", "Corrección de brillo manual con productos profesionales."],
    ["Sella", "1508974239320-0a029497e820", "Sellado protector: el agua resbala y el brillo se mantiene."],
  ],
};
export const processOf = (s, w = 800) => PROCESS[s?.id]?.map(([label, id, desc]) => ({ label, desc, src: unsplash(id, w) }));

// Miniatura de un servicio: una foto, o el collage de etapas (grande a la izquierda, dos a la derecha).
export function ServiceThumb({ s, w = 400, className = "", labels = false }) {
  const steps = processOf(s, w);
  if (!steps) return <img src={thumbOf(s, w)} alt="" loading="lazy" decoding="async" className={`loaded object-cover ${className}`} />;
  return (
    <div className={`grid grid-cols-[1.25fr_1fr] grid-rows-2 gap-[2px] bg-white ${className}`} aria-hidden="true">
      {steps.map((p, i) => (
        <div key={p.label} className={`relative overflow-hidden ${i === 0 ? "row-span-2" : ""}`}>
          <img src={p.src} alt="" loading="lazy" decoding="async" className="loaded absolute inset-0 h-full w-full object-cover" />
          {labels && (
            <span className="absolute bottom-1.5 left-1.5 whitespace-nowrap rounded-[5px] bg-[#141210]/80 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
              <span className="text-[#D4A017]">{i + 1}</span> {p.label}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
export const photoOf = (s) => PHOTOS[PHOTO_OF[s?.id] || (s?.category === "moto" ? "moto" : "car")];

// ─── Íconos propios (trazo uniforme 2) ──────────────────────────────
export const I = {
  chevron: (p) => <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}><path d="M8 5l5 5-5 5" /></svg>,
  arrow: (p) => <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}><path d="M4 10h12M11 5l5 5-5 5" /></svg>,
  check: (p) => <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}><path d="M4 10.5l4 4 8-9" /></svg>,
  plus: (p) => <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" {...p}><path d="M10 4v12M4 10h12" /></svg>,
  menu: (p) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" {...p}><path d="M4 7h16M4 12h16M4 17h10" /></svg>,
  close: (p) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>,
  bag: (p) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true" {...p}><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 016 0v2" /></svg>,
  truck: (p) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}><path d="M3 6h11v9H3zM14 9h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17.5" cy="17.5" r="1.8" /></svg>,
  shield: (p) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></svg>,
  phone: (p) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></svg>,
  star: (p) => <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true" {...p}><path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z" /></svg>,
};

export const press = "transition-[transform,background-color,box-shadow,filter] duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A7009]";
export const btnDark = `inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#141210] font-semibold text-white hover:bg-[#2a2622] ${press}`;
export const btnGold = `inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#D4A017] font-semibold text-[#141210] hover:bg-[#c8970f] ${press}`;

// ─── Comparador antes / después ────────────────────────────────────
export function BeforeAfter({ before, after, alt, className = "", eager = false, hint = false, sizes = "(min-width: 1024px) 50vw, 100vw" }) {
  const [pos, setPos] = useState(50);
  const [moved, setMoved] = useState(false);
  return (
    <div className={`relative overflow-hidden select-none bg-[#d9d4cc] ${className}`}>
      <img src={after} srcSet={srcSetOf(after)} sizes={sizes} alt={`${alt}, después del trabajo`} decoding="async" className="loaded absolute inset-0 h-full w-full object-cover"
        loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} draggable={false} />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={before} srcSet={srcSetOf(before)} sizes={sizes} alt={`${alt}, antes del trabajo`} decoding="async" className="loaded absolute inset-0 h-full w-full object-cover"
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

export function H2({ children, className = "", light = false }) {
  return (
    <h2 className={`font-heading text-[30px] font-extrabold leading-[1.06] tracking-[-0.025em] [text-wrap:balance] sm:text-[42px] ${light ? "text-white" : "text-[#141210]"} ${className}`}>
      {children}
    </h2>
  );
}


// ─── Beneficios exclusivos de la web (grande, para que se note) ─────
export const WEB_PERKS = [
  ["Gratis", "Recogida y entrega", "Vamos por tu vehículo y te lo devolvemos en Manizales. Por otros medios cuesta $9.000."],
  ["−50 %", "Recubrimiento cerámico", "Desde $1.400.000 (antes desde $2.800.000)."],
  ["10 = 1", "Tarjeta de fidelidad", "Con 10 servicios reservados aquí, tu siguiente Lavada Esencial es gratis."],
  ["10 %", "Separas tu cupo", "Eliges día y hora con cupos reales y pagas el resto al recibir tu vehículo."],
];

export function WebPerks({ cta, onCta, id = "beneficios" }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className="relative scroll-mt-20 overflow-hidden bg-[#141210] py-16 text-white lg:py-24">
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-x-16 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
          <div>
            <p className="text-[14px] font-semibold text-[#D4A017]">Solo reservando en esta página</p>
            <h2 id={`${id}-t`} className="mt-3 max-w-3xl font-heading text-[34px] font-extrabold leading-[1.04] tracking-[-0.035em] [text-wrap:balance] sm:text-[50px]">
              Reservar aquí te sale mejor.
            </h2>
          </div>
          <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-white/70 lg:mt-0 lg:pb-2">Mismo taller, mismo equipo y misma garantía. Pero si reservas por la web, esto va por nuestra cuenta.</p>
        </div>
        {/* Lista con valores, como una ficha de precios: sin tarjetas iguales */}
        <dl className="mt-10 grid border-t border-white/12 sm:grid-cols-2">
          {WEB_PERKS.map(([big, t, d]) => (
            <div key={t} className="grid grid-cols-[5.5rem_1fr] items-baseline gap-4 border-b border-white/12 py-6 sm:grid-cols-[7.5rem_1fr] sm:odd:pr-10 sm:even:border-l sm:even:pl-10">
              <dt className="font-heading text-[28px] font-extrabold leading-none tracking-[-0.03em] text-[#D4A017] tabular-nums sm:text-[36px]">{big}</dt>
              <dd>
                <p className="text-[17px] font-semibold leading-snug">{t}</p>
                <p className="mt-1 text-[14px] leading-relaxed text-white/60 sm:text-[15px]">{d}</p>
              </dd>
            </div>
          ))}
        </dl>
        {cta && (
          <button onClick={onCta} className={`mt-9 h-14 w-full px-8 text-[16px] sm:w-auto ${btnGold}`}>{cta} <I.arrow /></button>
        )}
      </div>
    </section>
  );
}

// ─── Cómo llegar (barra fija del celular) ─────────────────────────
export const MAPS_URL = "https://www.google.com/maps/dir/?api=1&destination=Esteticar+Manizales+Carrera+27+%2348-26";
export const WAZE_URL = "https://waze.com/ul?q=Carrera%2027%20%2348-26%20Manizales%20Caldas&navigate=yes";

const PinIcon = (p) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M12 21.2s-6.6-5.6-6.6-11A6.6 6.6 0 0 1 12 3.6a6.6 6.6 0 0 1 6.6 6.6c0 5.4-6.6 11-6.6 11Z" /><circle cx="12" cy="10.2" r="2.4" />
  </svg>
);

/** Botón "Llegar" para la barra fija: abre una mini hoja con Waze y Google Maps. */
export function DirectionsButton({ onPick }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const esc = (e) => e.key === "Escape" && setOpen(false);
    const out = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    window.addEventListener("keydown", esc);
    document.addEventListener("pointerdown", out);
    return () => { window.removeEventListener("keydown", esc); document.removeEventListener("pointerdown", out); };
  }, [open]);
  const pick = (app) => { onPick?.(app); setOpen(false); };
  const opt = "flex h-14 w-full items-center justify-between rounded-[16px] px-4 text-[16px] font-semibold";
  return (
    <div ref={box} className="contents">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Cómo llegar a Esteticar"
        className={`flex h-[58px] w-[62px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[18px] bg-white text-[#141210] ring-1 ring-[#141210]/12 ${press}`}>
        <PinIcon className="text-[#141210]" />
        <span className="text-[11px] font-semibold leading-none">Ubicación</span>
      </button>
      {open && (
        <>
          <div role="dialog" aria-label="Cómo llegar" className="absolute inset-x-3 bottom-full mb-2 rounded-[22px] bg-[#FDFCF9] p-3 shadow-[0_24px_50px_-18px_rgba(20,18,16,0.55)] ring-1 ring-[#141210]/[0.08] animate-fade-in">
            <div className="px-1 pb-3 pt-1">
              <p className="font-heading text-[17px] font-extrabold text-[#141210]">Cómo llegar</p>
              <p className="text-[14px] text-[#5a534b]">Carrera 27 #48-26, Manizales</p>
            </div>
            <div className="grid gap-2">
              <a href={WAZE_URL} target="_blank" rel="noopener noreferrer" onClick={() => pick("waze")} className={`${opt} bg-[#141210] text-white ${press}`}>Abrir en Waze <I.arrow /></a>
              <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" onClick={() => pick("google_maps")} className={`${opt} bg-[#141210]/[0.06] text-[#141210] ${press}`}>Abrir en Google Maps <I.arrow /></a>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
