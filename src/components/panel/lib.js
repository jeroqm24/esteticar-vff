// Utilidades del panel (sin React).
import { adminHeaders } from "../../lib/adminFetch";
import { fmtDate, fmtHour, weekday, addDays, buildCells, apptCellRange, occupancy, availability, serviceHours, isBlocked, blockedBays, blockOnDay, blockEnd, blockRepeats, isPause, holidayName, isWorkDay } from "../../lib/agenda";
import { SERVICES } from "../../lib/constants";

export const SITE = "https://www.esteticarmanizales.com";
export const ADDRESS = "Carrera 27 #48-26, Manizales";

export const money = (n) => "$" + Math.round(Number(n || 0)).toLocaleString("es-CO");
/** Lo que pagó el cliente por la página (puede ser más del anticipo, incluso todo). 0 si aún no está confirmado. */
export const paidOf = (a) => (a?.payment_status !== "aprobado" ? 0
  : Number(a.attribution?.paid_amount) || (a.attribution?.receipt?.ok ? Number(a.attribution.receipt.monto) : 0) || Number(a.deposit_amount) || 0);
/** Lo que falta cobrar al entregar (null si no se conoce el valor del servicio). */
export const restOf = (a) => (Number(a?.service_value) > 0 ? Math.max(0, Number(a.service_value) - paidOf(a)) : null);
export const shortMoney = (n) => {
  n = Number(n || 0);
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(".", ",")} M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)} mil`;
  return money(n);
};
export const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : "");
export const firstName = (n) => String(n || "").trim().split(/\s+/)[0] || "";
export const initials = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
export const digits = (p) => String(p || "").replace(/\D/g, "");
export const last10 = (p) => digits(p).slice(-10);
export const waPhone = (p) => { let d = digits(p); if (d.length === 10 && d.startsWith("3")) d = "57" + d; return d; };
export const waLink = (phone, text = "") => `https://wa.me/${waPhone(phone)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
export const openWA = (phone, text) => window.open(waLink(phone, text), "_blank", "noopener");
export const telLink = (phone) => `tel:+${waPhone(phone)}`;
export const prettyPhone = (p) => { const d = last10(p); return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : p || ""; };
export const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export const hourLabel = (h) => fmtHour(h ?? 8).replace(":00", "");
export const dayLabel = (iso, today) => {
  if (!iso) return "Sin fecha";
  if (iso === today) return "Hoy";
  if (iso === addDays(today, 1)) return "Mañana";
  if (iso === addDays(today, -1)) return "Ayer";
  return cap(fmtDate(iso));
};
export const whenLabel = (a, today) => `${dayLabel(a.iso, today)}, ${fmtHour(a.hour ?? 8)}`;
const LONG = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export const longDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return LONG.format(new Date(Date.UTC(y, m - 1, d, 12)));
};
/** Lunes de la semana de iso */
export const weekStart = (iso) => addDays(iso, -((weekday(iso) + 6) % 7));

export const isPickup = (a) => /recog|entreg|domicilio/i.test(a.traslado || "") && !/traigo y recojo/i.test(a.traslado || "");
export const stageOf = (a) => a.stage || "agendado";
export const priceOf = (a) => Number(a.sale_value) || Number(a.service_value) || parseInt(String(a.price_display || "").replace(/\D/g, ""), 10) || 0;
/** Horas de puesto que toma una cita (igual que la página: horas puestas a mano o las del servicio). */
export const duration = (a) => (Number(a.duration_hours) > 0 ? Math.ceil(a.duration_hours) : serviceHours(a.service, SERVICES));

export const STAGES = [
  { id: "agendado", label: "Por llegar", short: "Agendado", dot: "#9a9288", chip: "bg-[#141210]/[0.06] text-[#4a443d]", block: "bg-white border-[#d8d2c8]" },
  { id: "recibido", label: "Recibido", short: "Recibido", dot: "#3b82c4", chip: "bg-sky-100 text-sky-800", block: "bg-sky-50 border-sky-300" },
  { id: "en_proceso", label: "En proceso", short: "En proceso", dot: "#d08a0a", chip: "bg-amber-100 text-amber-800", block: "bg-amber-50 border-amber-300" },
  { id: "listo", label: "Listo para entregar", short: "Listo", dot: "#1a8f47", chip: "bg-emerald-100 text-emerald-800", block: "bg-emerald-50 border-emerald-300" },
  { id: "entregado", label: "Entregado", short: "Entregado", dot: "#b3aca2", chip: "bg-[#141210]/[0.05] text-[#8a8278]", block: "bg-[#f1eee8] border-[#e2ddd4] text-[#8a8278]" },
];
export const STAGE = Object.fromEntries(STAGES.map((s) => [s.id, s]));
export const NEXT_STAGE = { agendado: "recibido", recibido: "en_proceso", en_proceso: "listo", listo: "entregado" };
export const NEXT_LABEL = { agendado: "Llegó", recibido: "Empezar", en_proceso: "Está listo", listo: "Entregar" };

export const PAY = {
  por_revisar: { label: "Comprobante por revisar", chip: "bg-[#D4A017]/20 text-[#7a5800]" },
  pendiente: { label: "Falta comprobante", chip: "bg-red-50 text-red-700" },
  aprobado: { label: "Anticipo pagado", chip: "bg-emerald-50 text-emerald-700" },
  rechazado: { label: "Pago rechazado", chip: "bg-red-50 text-red-700" },
};

export const CHANNEL = (a) => {
  const c = norm(a.attribution?.channel || a.channel || a.origin || "");
  if (/anuncio.*meta|fbclid/.test(c)) return "Anuncios Meta";
  if (/google/.test(c)) return "Google";
  if (/insta/.test(c)) return "Instagram";
  if (/whats|bot/.test(c)) return "WhatsApp";
  if (/web/.test(c)) return "Página web";
  if (/manual|agenda|taller/.test(c)) return "En el taller";
  return c ? cap(c) : "Otro";
};

/** Llama al servidor. Nunca espera para siempre: si no responde a tiempo, falla con un aviso claro. */
export async function api(path, { wait, ...opts } = {}) {
  const write = !!opts.method && opts.method !== "GET";
  const ctl = new AbortController();
  let timer;
  const late = new Promise((_, fail) => {
    timer = setTimeout(() => {
      fail(new Error(write ? "El servidor no respondió. Revisa si quedó guardado antes de repetir." : "El servidor está tardando. Intenta de nuevo."));
      ctl.abort();
    }, wait || (write ? 30000 : 20000));
  });
  const call = async () => {
    const headers = await adminHeaders();
    let r;
    try { r = await fetch(path, { ...opts, headers, signal: ctl.signal }); }
    catch { throw new Error("No hay conexión a internet. Intenta de nuevo."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || `Error ${r.status}`); e.status = r.status; e.full = !!j.full; throw e; }
    return j;
  };
  try { return await Promise.race([call(), late]); } finally { clearTimeout(timer); }
}

/** Identificador creado aquí, para que lo nuevo se vea y se pueda deshacer sin esperar al servidor. */
export const newId = () => {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0")).join("");
};

/** Lo último que cargó cada sección, para que al volver a ella aparezca al instante. Se borra al salir del panel. */
export const memo = {};

// ─── Cupos: el mismo cálculo que usa la página de reservas (src/lib/agenda.js) ───
const forEngine = (a) => ({ ...a, date: a.iso || a.date, time: a.hour != null ? `${a.hour}:00` : a.time });
const live = (appts, excludeId) => appts.filter((a) => !a.cancelled && a.payment_status !== "rechazado" && a.id !== excludeId).map(forEngine);
export { holidayName, isWorkDay, isBlocked, blockedBays };

/** Por qué un día no se trabaja (o null si se trabaja). */
export const closedReason = (cfg, iso) => {
  const h = holidayName(iso);
  if (h) return `Festivo · ${h}`;
  if (weekday(iso) === 0) return "Domingo";
  return isWorkDay(cfg, iso) ? null : "Cerrado";
};

/** Bloqueos que tocan un día */
export const blocksOf = (blocks, iso) => (blocks || []).filter((b) => blockOnDay(b, iso));
/** ¿Cómo está un día? "full" si todo el taller está bloqueado, "part" si es solo un rato o algunos puestos, o null. */
export const blockLevel = (cfg, blocks, iso) => {
  if (!blocks?.length || !isWorkDay(cfg, iso) || !blocksOf(blocks, iso).length) return null;
  const [o, c] = cfg.open[weekday(iso)];
  let all = true, some = false;
  for (let h = o; h < c; h++) { const n = blockedBays(blocks, iso, h); if (n > 0) some = true; if (n < cfg.bays) all = false; }
  return all ? "full" : some ? "part" : null;
};

/**
 * Qué pasa si se guarda este bloqueo: horas y días que deja de ofrecer la página y las citas que se cruzan.
 * Un bloqueo de algunos puestos solo choca con citas si ya no queda dónde atenderlas.
 */
export function blockImpact(cfg, appts, blocks, draft, today, now = 0) {
  const start = draft.date > today ? draft.date : today;
  const end = blockEnd(draft) || addDays(start, 90);
  if (end < start) return { hours: 0, days: 0, conflicts: [] };
  const span = Math.min(370, Math.round((Date.parse(end) - Date.parse(start)) / 864e5) + 1);
  const cells = buildCells(cfg, addDays(start, -14), span + 14);
  const others = (blocks || []).filter((b) => b.id !== draft.id);
  const active = appts.filter((a) => !a.cancelled && a.payment_status !== "rechazado" && stageOf(a) !== "entregado" && a.iso);
  const occ = occupancy(cfg, cells, live(active), [...others, draft], SERVICES);
  const hit = cells.map((c) => (c.date > today || (c.date === today && c.hour >= Math.floor(now))) && c.date >= start && blockedBays([draft], c.date, c.hour) > 0);
  const days = new Set(cells.filter((_, i) => hit[i]).map((c) => c.date));
  const conflicts = active.filter((a) => {
    const r = apptCellRange(cells, forEngine(a), SERVICES);
    if (!r || a.iso < cells[0]?.date) return false;
    for (let i = r[0]; i < r[1]; i++) if (hit[i] && occ.get(cells[i].key) > cfg.bays && (i === r[0] || !isPause(cfg, draft, cells[i].date))) return true;
    return false;
  }).sort((a, b) => `${a.iso}${String(a.hour ?? 8).padStart(2, "0")}`.localeCompare(`${b.iso}${String(b.hour ?? 8).padStart(2, "0")}`));
  const pause = cells.some((c, i) => hit[i] && isPause(cfg, draft, c.date));
  return { pause, hours: hit.filter(Boolean).length, days: days.size, conflicts, open: blockRepeats(draft) && !draft.to };
}

/** Puestos ocupados en cada hora de un día, contando trabajos largos que vienen de días anteriores. Bloqueos = Infinity. */
export function loadByHour(cfg, appts, blocks, iso) {
  const cells = buildCells(cfg, addDays(iso, -14), 15);
  const occ = occupancy(cfg, cells, live(appts), blocks || [], SERVICES);
  const out = {};
  for (const c of cells) if (c.date === iso) out[c.hour] = occ.get(c.key);
  return out;
}

/** Cupos libres por hora de entrada para un trabajo de `hrs` horas (igual que en la página). { 8: 2, 9: 0, … } */
export function freeByHour(cfg, appts, blocks, iso, hrs, excludeId) {
  const day = availability(cfg, { appts: live(appts, excludeId), blocks: blocks || [], services: SERVICES, fromDate: iso, days: 1, needHours: hrs, now: { date: "", hour: -1 } })[0];
  const out = {};
  for (const s of day?.slots || []) out[parseInt(s.time, 10)] = s.free;
  return out;
}

/** Tramos de cada cita dentro de un día: { a, from, to, carried, continues }. */
export function daySpans(cfg, appts, iso) {
  const cells = buildCells(cfg, addDays(iso, -14), 45);
  const out = [];
  for (const a of appts) {
    if (a.cancelled || a.payment_status === "rechazado") continue;
    if (stageOf(a) === "entregado" && a.iso !== iso) continue;
    const r = a.iso ? apptCellRange(cells, forEngine(a), SERVICES) : null;
    let hrs = r ? cells.slice(r[0], r[1]).filter((c) => c.date === iso).map((c) => c.hour) : [];
    if (!hrs.length && a.iso === iso) hrs = [a.hour ?? 8]; // cita en día cerrado: igual se muestra
    if (!hrs.length) continue;
    out.push({ a, from: Math.min(...hrs), to: Math.max(...hrs) + 1, carried: a.iso < iso, continues: r ? cells[r[1] - 1].date > iso : false });
  }
  return out.sort((x, y) => x.from - y.from);
}

// Mensaje para invitar a reservar por la página (donde está la tarjeta de fidelidad)
export const inviteWeb = (name, card) => {
  const first = String(name || "").trim().split(/\s+/)[0];
  const hi = `Hola${first ? " " + first : ""}, te escribimos de Esteticar.`;
  const body = card?.available > 0
    ? " Tu tarjeta de fidelidad está completa: tu próxima Lavada Esencial es gratis. Reserva cuando quieras por nuestra página y te la aplicamos."
    : card && (card.progress > 0 || card.pending > 0)
      ? ` Ya llevas ${card.progress} de ${card.goal} sellos en tu tarjeta: con ${card.goal}, tu siguiente Lavada Esencial es gratis. Cada reserva por la página suma un sello.`
      : " Cuando reservas por nuestra página tienes recogida y entrega gratis y tu tarjeta de fidelidad: arranca con el primer sello de regalo, cada servicio suma otro y con 10, tu siguiente Lavada Esencial es gratis.";
  return `${hi}${body}\n\nReserva aquí: ${SITE}`;
};
