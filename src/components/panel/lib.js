// Utilidades del panel (sin React).
import { adminHeaders } from "../../lib/adminFetch";
import { fmtDate, fmtHour, weekday, addDays } from "../../lib/agenda";

export const SITE = "https://www.esteticarmanizales.com";
export const ADDRESS = "Carrera 27 #48-26, Manizales";

export const money = (n) => "$" + Math.round(Number(n || 0)).toLocaleString("es-CO");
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
export const longDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
};
/** Lunes de la semana de iso */
export const weekStart = (iso) => addDays(iso, -((weekday(iso) + 6) % 7));

export const isPickup = (a) => /recog|entreg|domicilio/i.test(a.traslado || "") && !/traigo y recojo/i.test(a.traslado || "");
export const stageOf = (a) => a.stage || "agendado";
export const priceOf = (a) => Number(a.sale_value) || Number(a.service_value) || parseInt(String(a.price_display || "").replace(/\D/g, ""), 10) || 0;
export const duration = (a) => Math.max(1, Number(a.duration_hours) || 2);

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

export async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: await adminHeaders() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}

/** Puestos ocupados por hora en un día (para avisar si se pasa de cupo). */
export function loadByHour(appts, iso) {
  const out = {};
  for (const a of appts) {
    if (a.cancelled || a.iso !== iso || stageOf(a) === "entregado") continue;
    const h0 = a.hour ?? 8;
    for (let h = h0; h < h0 + duration(a); h++) out[h] = (out[h] || 0) + 1;
  }
  return out;
}
