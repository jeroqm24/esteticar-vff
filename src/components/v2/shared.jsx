import React, { useEffect, useRef, useState } from "react";
import { addDays, fmtDate, fmtHour, hourOf, nowBogota } from "../../lib/agenda";
import { AppIcon, card, SectionTag, ICONS } from "./appkit";
import { SERVICES } from "../../lib/constants";

// Piezas de diseño compartidas por la página principal y las páginas de cada servicio.
export const fmt = (n) => "$" + Number(n || 0).toLocaleString("es-CO");
// Cerámico con promo web −50 %: precio fijo por vehículo; el regular es el doble
export const CERAMIC_PROMO = { now: 1400000, before: 2800000, truckNow: 1650000, truckBefore: 3300000 };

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
  "brillado-maquina": "paint", "brillado-mano": "paint", "desmanchado": "paint", "porcelanizado": "paint",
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
  "lavada-esencial-moto": "1578474005126-89909099fed6",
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
  if (SVC_FILE[s?.id]) return `/svc/${SVC_FILE[s.id]}-600.webp`; // foto propia guardada en /svc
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
// Nombre corto de cada servicio dentro de un combo (etiqueta sobre la foto)
const SHORT = {
  "lavada-esencial-carro": "Lavada", "brillado-maquina": "Brillado", "descontaminacion-vidrios": "Vidrios", "descontaminacion-panoramico": "Panorámico", "tratamiento-3en1-maquina": "3 en 1",
  "lavado-cojineria": "Cojinería", "mantenimiento-interior-alfombrado": "Interior", "restauracion-farolas": "Farolas", "limpieza-motor": "Motor",
  "lavado-chasis": "Chasis", "lavada-esencial-moto": "Lavada", "brillado-tanque-moto": "Tanque", "brillado-farolas-moto": "Farolas",
  "tratamiento-3en1-manual-moto": "3 en 1", "tratamiento-3en1-maquina-moto": "3 en 1", "descontaminacion-tuberia": "Tubería",
};
export const shortOf = (id) => SHORT[id] || SERVICES.find((s) => s.id === id)?.name || id;
// Combos: tres fotos de nuestro servidor, elegidas para que ninguna foto grande se repita entre combos
const COMBO_PHOTOS = {
  "combo-brillo": [["lavada-esencial-carro", "Lavada"], ["brillado-maquina", "Brillado"], ["descontaminacion-panoramico", "Panorámico"]],
  "combo-como-nuevo": [["tratamiento-3en1-manual", "3 en 1"], ["mantenimiento-interior-cojineria", "Cojinería"], ["recubrimiento-ceramico", "Sellado"]],
  "combo-concesionario": [["tratamiento-3en1-maquina", "3 en 1"], ["mantenimiento-interior-alfombrado", "Interior"], ["restauracion-farolas", "Farolas"]],
  "combo-brillo-moto": [["lavada-esencial-moto", "Lavada"], ["brillado-tanque-moto", "Tanque"], ["brillado-farolas-moto", "Farolas"]],
  "combo-como-nueva-moto": [["porcelanizado-moto", "3 en 1"], ["descontaminacion-tuberia", "Tubería"], ["recubrimiento-ceramico-moto", "Sellado"]],
  "combo-full-moto": [["tratamiento-3en1-maquina-moto", "3 en 1"], ["brillado-farolas-moto", "Farolas"], ["descontaminacion-tuberia", "Tubería"]],
};
const comboSteps = (s) => (COMBO_PHOTOS[s.id] || s.items.slice(0, 3).map((id) => [id, shortOf(id)])).map(([id, label]) => {
  const it = SERVICES.find((x) => x.id === id);
  const f = svcFile(id);
  return { label, desc: it?.description || "", src: `/svc/${f}-600.webp`, srcSet: `/svc/${f}-600.webp 600w, /svc/${f}-1200.webp 1200w` };
});
export const processOf = (s, w = 800) => (s?.combo ? comboSteps(s) : PROCESS[s?.id]?.map(([label, id, desc]) => ({ label, desc, src: unsplash(id, w) })));

// Miniatura de un servicio: una foto, o el collage de etapas (grande a la izquierda, dos a la derecha).
// Fotos de Unsplash en el tamaño justo para cada pantalla
const setOf = (src) => (/images\.unsplash\.com/.test(src) ? [480, 800, 1200].map((x) => `${src.replace(/w=\d+/, `w=${x}`)} ${x}w`).join(", ") : srcSetOf(src));

// Foto principal de cada servicio guardada en nuestro servidor (600 y 1200 px): carga mucho más rápido que desde Unsplash.
// Si cambias una foto en UNSPLASH o PROCESS, vuelve a generar public/svc/<id>-600.webp y -1200.webp.
// El celular guarda estas fotos mucho tiempo: si cambias una, guárdala con otro nombre y anótalo aquí (y en index.html).
const SVC_FILE = {
  "lavada-esencial-moto": "lavada-esencial-moto-c", "brillado-mano": "brillado-mano", "desmanchado": "desmanchado",
  // comparten foto con el servicio parecido
  "descontaminacion-panoramico": "descontaminacion-vidrios", "mantenimiento-plasticos": "mantenimiento-interior-alfombrado", "restauracion-farola-moto": "brillado-farolas-moto",
};
function svcFile(id) { return SVC_FILE[id] || id; }
const HERO_LOCAL = new Set(["brillado-mano","desmanchado","descontaminacion-panoramico","mantenimiento-plasticos","restauracion-farola-moto","brillado-farolas-moto","brillado-maquina","brillado-tanque-moto","descontaminacion-tuberia","descontaminacion-vidrios","lavada-esencial-carro","lavada-esencial-moto","lavado-chasis","lavado-cojineria","lavado-techo","limpieza-motor","mantenimiento-interior-alfombrado","mantenimiento-interior-cojineria","porcelanizado","porcelanizado-moto","recubrimiento-ceramico","recubrimiento-ceramico-moto","restauracion-farolas","tratamiento-3en1-manual","tratamiento-3en1-manual-moto","tratamiento-3en1-maquina","tratamiento-3en1-maquina-moto"]);
const heroOf = (id) => { if (!HERO_LOCAL.has(id)) return null; const f = svcFile(id); return { src: `/svc/${f}-1200.webp`, srcSet: `/svc/${f}-600.webp 600w, /svc/${f}-1200.webp 1200w` }; };

// priority: la foto principal de la página (carga primero, sin esperar)
export function ServiceThumb({ s, w = 400, className = "", labels = false, priority = false }) {
  const steps = processOf(s, w);
  const load = priority ? { loading: "eager", fetchPriority: "high" } : { loading: "lazy" };
  const hero = priority ? heroOf(s?.id) : null;
  if (!steps) return <img src={hero?.src || thumbOf(s, w)} srcSet={priority ? hero?.srcSet || setOf(thumbOf(s, w)) : undefined} sizes={priority ? "(min-width: 1024px) 48vw, 100vw" : undefined} alt="" {...load} decoding="async" className={`loaded object-cover ${className}`} />;
  return (
    <div className={`grid grid-cols-[1.25fr_1fr] grid-rows-2 gap-[2px] bg-white ${className}`} aria-hidden="true">
      {steps.map((p, i) => (
        <div key={p.label} className={`relative overflow-hidden ${i === 0 ? "row-span-2" : ""}`}>
          <img src={hero && i === 0 ? hero.src : p.src} srcSet={p.srcSet || (priority ? (hero && i === 0 ? hero.srcSet : setOf(p.src)) : undefined)} sizes={p.srcSet && !priority ? (i === 0 ? "(min-width: 1024px) 18vw, 50vw" : "(min-width: 1024px) 14vw, 40vw") : priority ? (i === 0 ? (hero ? "(min-width: 1024px) 48vw, 100vw" : "(min-width: 1024px) 27vw, 56vw") : "(min-width: 1024px) 21vw, 44vw") : undefined}
            alt="" {...(priority && i === 0 ? load : { loading: priority ? "eager" : "lazy" })} decoding="async" className="loaded absolute inset-0 h-full w-full object-cover" />
          {labels && (
            <span className="absolute bottom-1.5 left-1.5 whitespace-nowrap rounded-[5px] bg-[#141210]/85 px-1.5 py-0.5 text-[10px] font-bold text-white">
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
export const btnGold = `inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[linear-gradient(180deg,#F7D35A_0%,#E5B323_48%,#D4A017_100%)] font-semibold text-[#141210] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_10px_22px_-12px_rgba(154,112,9,0.75)] ring-1 ring-[#B58508]/30 hover:brightness-[1.04] ${press}`;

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
    <h2 className={`font-heading text-[25px] font-extrabold leading-[1.1] tracking-[-0.025em] [text-wrap:balance] sm:text-[42px] sm:leading-[1.06] ${light ? "text-white" : "text-[#141210]"} ${className}`}>
      {children}
    </h2>
  );
}


// ─── Beneficios exclusivos de la web (grande, para que se note) ─────
export const WEB_PERKS = [
  ["Gratis", "Recogida y entrega", "En Manizales. Por otros medios cuesta $9.000.", "car"],
  ["−50 %", "Recubrimiento cerámico", "Carro $1.400.000, camioneta $1.650.000.", "tag"],
  ["10 = 1", "Tarjeta de fidelidad", "10 sellos, 1 Lavada Esencial gratis. El primero va de regalo.", "card"],
  ["10 %", "Separas tu cupo", "El resto, al recibir tu vehículo.", "wallet"],
];

export function WebPerks({ cta, onCta, id = "beneficios" }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className="scroll-mt-20 bg-[#F7F5F0] py-9 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionTag tone="gold" icon="gift">Solo reservando en esta página</SectionTag>
        <h2 id={`${id}-t`} className="mt-3 max-w-3xl font-heading text-[25px] font-extrabold leading-[1.08] tracking-[-0.03em] text-[#141210] [text-wrap:balance] sm:text-[46px]">
          Reservar aquí te sale mejor.
        </h2>
        <p className="mt-1.5 max-w-xl text-[15px] leading-relaxed text-[#5a534b] sm:mt-3 sm:text-[17px]">Mismo taller y misma garantía. Esto va por nuestra cuenta.</p>
        <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-4">
          {WEB_PERKS.map(([big, t, d, icon]) => (
            <li key={t} className={`flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-5 ${card}`}>
              <AppIcon name={icon} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="font-heading text-[22px] font-extrabold leading-none tracking-[-0.03em] text-[#9A7009] tabular-nums sm:text-[28px]">{big}</p>
                <p className="mt-1.5 text-[15px] font-semibold leading-snug text-[#141210] sm:mt-2 sm:text-[17px]">{t}</p>
                <p className="mt-0.5 text-[14px] leading-snug text-[#5a534b] sm:leading-relaxed">{d}</p>
              </div>
            </li>
          ))}
        </ul>
        {cta && (
          <button onClick={onCta} className={`mt-4 h-12 w-full px-8 text-[16px] sm:mt-8 sm:h-14 sm:w-auto ${btnGold}`}>{cta} <I.arrow /></button>
        )}
      </div>
    </section>
  );
}

// ─── Cómo llegar (barra fija del celular) ─────────────────────────
export const MAPS_URL = "https://www.google.com/maps/dir/?api=1&destination=Esteticar+Manizales+Carrera+27+%2348-26";
export const WAZE_URL = "https://waze.com/ul?q=Carrera%2027%20%2348-26%20Manizales%20Caldas&navigate=yes";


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
        className={`flex h-[58px] w-[66px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[18px] bg-gradient-to-b from-[#EEF4FC] to-[#D9E7F8] text-[#234b78] shadow-[inset_0_1px_0_#fff,0_10px_22px_-12px_rgba(35,75,120,0.55)] ring-1 ring-[#234b78]/15 ${press}`}>
        <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">{ICONS.pin}</svg>
        <span className="text-[11px] font-bold leading-none">Ubicación</span>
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
