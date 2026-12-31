// Motor de agenda: cuántos puestos de trabajo están ocupados cada hora.
// Lo usan el servidor (cupos públicos, página "Mi carro") y el panel admin.
// Sin dependencias: fechas como texto 'YYYY-MM-DD' y horas enteras (hora de Colombia).

export const DEFAULT_AGENDA = {
  bays: 3,                                   // carros que se pueden trabajar al mismo tiempo
  open: { 1: [8, 17], 2: [8, 17], 3: [8, 17], 4: [8, 17], 5: [8, 17], 6: [8, 14] }, // [abre, cierra) por día (1 = lunes)
};

export const STAGES = [
  ["recibido", "Recibido"],
  ["en_proceso", "En proceso"],
  ["listo", "Listo para entregar"],
  ["entregado", "Entregado"],
];

export function parseAgenda(raw) {
  let v = raw;
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { v = null; } }
  const cfg = { ...DEFAULT_AGENDA, ...(v && typeof v === "object" ? v : {}) };
  cfg.bays = Math.min(20, Math.max(1, parseInt(cfg.bays, 10) || DEFAULT_AGENDA.bays));
  cfg.open = { ...DEFAULT_AGENDA.open, ...(cfg.open || {}) };
  delete cfg.open[0]; // los domingos no se trabaja
  delete cfg.cameras; // ya no se usan cámaras
  return cfg;
}

// ─── Fechas ────────────────────────────────────────────────────────
const pad = (n) => String(n).padStart(2, "0");
export const addDays = (date, n) => {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};
export const weekday = (date) => { const [y, m, d] = date.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
/** Fecha y hora actuales en Colombia (UTC-5, sin horario de verano). */
export const nowBogota = () => {
  const t = new Date(Date.now() - 5 * 3600 * 1000);
  return { date: `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`, hour: t.getUTCHours() + t.getUTCMinutes() / 60 };
};
export const hourOf = (time) => { const m = String(time || "").match(/(\d{1,2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?/i); if (!m) return null; let h = parseInt(m[1], 10); const pm = m[3] && /p/i.test(m[3]); if (pm && h < 12) h += 12; if (m[3] && !pm && h === 12) h = 0; return h; };
export const fmtHour = (h) => { const hh = h % 12 === 0 ? 12 : h % 12; return `${hh}:00 ${h < 12 ? "a.m." : "p.m."}`; };
const DAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const fmtDate = (date) => { const [, m, d] = date.split("-").map(Number); return `${DAYS[weekday(date)]} ${d} ${MONTHS[m - 1]}`; };

// ─── Fechas como las guarda el bot ─────────────────────────────────
// El bot y el admin guardan "martes, 8 de septiembre a las 15:30" (a veces con año).
const MESES = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
const DIAS_LARGOS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/**
 * Convierte la fecha guardada a 'YYYY-MM-DD'. Acepta '2026-09-08' o texto en español.
 * Sin año: se usa el año de creación de la cita; si queda muy en el pasado frente a esa fecha, el año siguiente.
 */
export function toISODate(value, createdAt) {
  const s = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = norm(s).match(/(\d{1,2})\s+de\s+([a-z]+)(?:\s+(?:de|del)\s+(\d{4}))?/);
  if (!m || !MESES[m[2]]) return null;
  const day = parseInt(m[1], 10), month = MESES[m[2]];
  let year = m[3] ? parseInt(m[3], 10) : null;
  if (!year) {
    const ref = createdAt ? String(createdAt).slice(0, 10) : nowBogota().date;
    year = parseInt(ref.slice(0, 4), 10);
    const candidate = `${year}-${pad(month)}-${pad(day)}`;
    if (candidate < addDays(ref, -30)) year += 1; // ej: creada en diciembre para el 5 de enero
  }
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Hora de la cita: del campo time o, si no hay, del texto de la fecha ("a las 9:30"). */
export const apptHour = (a) => hourOf(a.time) ?? hourOf(String(a.date || "").split(/a las/i)[1]) ?? null;

/** 'YYYY-MM-DD' + '09:00' → "jueves, 17 de diciembre de 2026 a las 9:00 a.m." (formato del bot). */
export function spanishDate(iso, time) {
  const [y, m, d] = iso.split("-").map(Number);
  const h = hourOf(time);
  const hh = h == null ? "" : ` a las ${h % 12 === 0 ? 12 : h % 12}:${String(time).split(":")[1] || "00"} ${h < 12 ? "a.m." : "p.m."}`;
  return `${DIAS_LARGOS[weekday(iso)]}, ${d} de ${MESES_LARGOS[m - 1]} de ${y}${hh}`;
}

// ─── Duraciones ────────────────────────────────────────────────────
const WORKDAY = 9;
const WORKWEEK = 51; // lunes a viernes 9 h + sábado 6 h
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
/** "45 minutos" → 0.75 · "1:30-2 horas" → 2 · "2 días" → 18 · "1-2 días" → 18 (horas de taller, con fracción) */
export function hoursFromText(t) {
  const s = norm(t).replace(/(\d+):(\d\d)/g, (_, h, m) => String(+h + m / 60));
  const nums = (s.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => parseFloat(n.replace(",", ".")));
  const max = nums.length ? Math.max(...nums) : 0;
  if (!max) return 0;
  if (/semana/.test(s)) return Math.ceil(max) * WORKWEEK;
  return /dia/.test(s) ? Math.ceil(max) * WORKDAY : /min/.test(s) ? max / 60 : max;
}
/** Horas de puesto de varios servicios: suma los minutos reales y al final redondea a la hora completa. */
export const sumHours = (list) => Math.max(1, Math.ceil(list.reduce((t, s) => t + (hoursFromText(s?.time) || 3), 0) - 1e-6));
/** Horas de puesto para un texto de servicios ("A + B") usando el catálogo. Desconocido = 3 h. */
export function serviceHours(serviceText, services = []) {
  const parts = String(serviceText || "").split(/\s*\+\s*|,\s*/).filter(Boolean);
  if (!parts.length) return 3;
  return sumHours(parts.map((p) => services.find((s) => norm(s.name) === norm(p))
    || services.find((s) => norm(p).includes(norm(s.name)))
    || services.find((s) => norm(s.name).includes(norm(p)))));
}

// ─── Festivos de Colombia ──────────────────────────────────────────
// Ley 51 de 1983 (Ley Emiliani): unos festivos se corren al lunes siguiente; los de Semana Santa dependen de la Pascua.
const isoOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
function easterSunday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return isoOf(y, month, day);
}
const toMonday = (date) => addDays(date, (8 - weekday(date)) % 7);
const holidayCache = new Map();
/** { "YYYY-MM-DD": "Nombre del festivo" } para un año */
export function holidaysCO(year) {
  if (holidayCache.has(year)) return holidayCache.get(year);
  const e = easterSunday(year), out = {};
  const fixed = [[1, 1, "Año Nuevo"], [5, 1, "Día del Trabajo"], [7, 20, "Día de la Independencia"], [8, 7, "Batalla de Boyacá"], [12, 8, "Inmaculada Concepción"], [12, 25, "Navidad"]];
  const moved = [[1, 6, "Día de los Reyes Magos"], [3, 19, "Día de San José"], [6, 29, "San Pedro y San Pablo"], [8, 15, "La Asunción de la Virgen"], [10, 12, "Día de la Diversidad Étnica y Cultural"], [11, 1, "Todos los Santos"], [11, 11, "Independencia de Cartagena"]];
  for (const [m, d, n] of fixed) out[isoOf(year, m, d)] = n;
  for (const [m, d, n] of moved) out[toMonday(isoOf(year, m, d))] = n;
  if (year >= 2027) out[toMonday(isoOf(year, 7, 9))] = "Virgen de Chiquinquirá"; // Ley 2578 de 2026
  out[addDays(e, -3)] = "Jueves Santo";
  out[addDays(e, -2)] = "Viernes Santo";
  out[addDays(e, 43)] = "Ascensión del Señor";
  out[addDays(e, 64)] = "Corpus Christi";
  out[addDays(e, 71)] = "Sagrado Corazón";
  holidayCache.set(year, out);
  return out;
}
/** Nombre del festivo o null */
export const holidayName = (date) => (date ? holidaysCO(Number(date.slice(0, 4)))[date] || null : null);
/** ¿Se trabaja ese día? (no domingos, no festivos, y que tenga horario) */
export const isWorkDay = (cfg, date) => !!cfg.open[weekday(date)] && weekday(date) !== 0 && !holidayName(date);

// ─── Celdas de trabajo (una por hora hábil) ────────────────────────
export function buildCells(cfg, fromDate, days) {
  const cells = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(fromDate, i);
    if (!isWorkDay(cfg, date)) continue;
    const o = cfg.open[weekday(date)];
    for (let h = o[0]; h < o[1]; h++) cells.push({ date, hour: h, key: `${date}T${pad(h)}` });
  }
  return cells;
}
const firstCellAtOrAfter = (cells, date, hour) => cells.findIndex((c) => c.date > date || (c.date === date && c.hour >= hour));

/** Fecha y hora de entrega calculadas: el fin de las horas de puesto a partir de la entrada. */
export function estimateDelivery(cfg, date, time, hours) {
  const h = hourOf(time) ?? 8;
  const cells = buildCells(cfg, date, 30);
  const i = firstCellAtOrAfter(cells, date, h);
  if (i < 0) return null;
  const last = cells[Math.min(cells.length - 1, i + Math.max(1, hours) - 1)];
  const endHour = last.hour + 1;
  const close = cfg.open[weekday(last.date)]?.[1];
  return { date: last.date, time: `${pad(Math.min(endHour, close || endHour))}:00` };
}

const parseDelivery = (s) => { const m = String(s || "").match(/^(\d{4}-\d{2}-\d{2})[T ](\d{1,2})/); return m ? { date: m[1], hour: parseInt(m[2], 10) } : null; };

/**
 * Ocupación por celda. appts: [{ date, time, service, duration_hours, delivery_at, stage, status }]
 * blocks: ver "Bloqueos" más abajo.
 */
/**
 * Horas hábiles que ocupa una cita (índices en cells). Un trabajo largo sigue al día hábil siguiente;
 * si tiene hora de entrega puesta a mano, ocupa hasta esa hora. Es la misma regla para la página y el panel.
 */
export function apptCellRange(cells, a, services = []) {
  const date = toISODate(a.date, a.created_date);
  if (!date) return null;
  const start = firstCellAtOrAfter(cells, date, apptHour(a) ?? 8);
  if (start < 0) return null;
  const del = parseDelivery(a.delivery_at);
  let n;
  if (del) {
    const end = firstCellAtOrAfter(cells, del.date, del.hour);
    n = (end < 0 ? cells.length : end) - start;
  } else {
    n = Number(a.duration_hours) > 0 ? Math.ceil(a.duration_hours) : serviceHours(a.service, services);
  }
  return [start, Math.min(cells.length, start + Math.max(1, n))];
}
// ─── Bloqueos ──────────────────────────────────────────────────────
// { date, to, period, from, until, weekdays, bays, skip, reason }
//   date → to: un día o un rango. Con weekdays se repite esos días de la semana (sin `to` = siempre).
//   period: 'full' | 'morning' | 'afternoon' | 'hours' (de `from` a `until`, hora entera; until no se incluye).
//   bays: cuántos puestos se cierran (sin valor = todo el taller). skip: días que quedaron abiertos por excepción.
const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && isoOf(...s.split("-").map(Number)) === s;
export const blockRepeats = (b) => Array.isArray(b.weekdays) && b.weekdays.length > 0;
/** Último día del bloqueo (null = no termina) */
export const blockEnd = (b) => b.to || (blockRepeats(b) ? null : b.date);
export const blockHours = (b) => (b.period === "morning" ? [0, 12] : b.period === "afternoon" ? [12, 24] : b.period === "hours" ? [Number(b.from), Number(b.until)] : [0, 24]);
export const blockOnDay = (b, date) => {
  const end = blockEnd(b);
  return date >= b.date && (!end || date <= end) && (!blockRepeats(b) || b.weekdays.includes(weekday(date))) && !(b.skip || []).includes(date);
};
/** Puestos cerrados en esa hora: 0, un número, o Infinity si se cierra todo el taller. */
export const blockedBays = (blocks = [], date, hour) => blocks.reduce((n, b) => {
  if (!blockOnDay(b, date)) return n;
  const [from, until] = blockHours(b);
  return hour >= from && hour < until ? n + (Number(b.bays) > 0 ? Number(b.bays) : Infinity) : n;
}, 0);
/**
 * Pausa corta (el almuerzo, una reunión): hasta 2 horas y el taller sigue abierto después.
 * No llegan carros en ese rato, pero los trabajos que ya empezaron siguen: si no, un almuerzo diario
 * dejaría sin cupo todo lo que dure más de medio día.
 */
export const isPause = (cfg, b, date) => {
  const o = cfg.open[weekday(date)];
  if (!o) return false;
  const [from, until] = blockHours(b);
  return until < o[1] && until - Math.max(from, o[0]) <= 2;
};
/** ¿Está cerrado todo el taller a esa hora? */
export const isBlocked = (blocks = [], date, hour) => blockedBays(blocks, date, hour) === Infinity;

/** Revisa y limpia un bloqueo que llega del panel. Devuelve { block } o { error }. */
export function cleanBlock(raw, cfg = DEFAULT_AGENDA) {
  const r = raw || {};
  if (!isIso(r.date)) return { error: "Elige el día que quieres bloquear." };
  const to = r.to || null;
  if (to && !isIso(to)) return { error: "Revisa la fecha final." };
  if (to && to < r.date) return { error: "La fecha final es anterior a la inicial." };
  if (to && to > addDays(r.date, 366)) return { error: "El bloqueo puede durar máximo un año." };
  if (!["full", "morning", "afternoon", "hours"].includes(r.period)) return { error: "Elige qué horas quieres bloquear." };
  const weekdays = Array.isArray(r.weekdays) ? [...new Set(r.weekdays.map(Number))].filter((d) => d >= 1 && d <= 6).sort() : [];
  if (Array.isArray(r.weekdays) && r.weekdays.length && !weekdays.length) return { error: "Elige qué días de la semana se repite." };
  const block = { date: r.date, period: r.period, reason: String(r.reason || "").trim().slice(0, 80) || null };
  if (to && (to !== r.date || weekdays.length)) block.to = to;
  if (weekdays.length) block.weekdays = weekdays;
  if (r.period === "hours") {
    const from = Number(r.from), until = Number(r.until);
    if (!Number.isInteger(from) || !Number.isInteger(until) || from < 0 || until > 24 || from >= until) return { error: "Revisa las horas del bloqueo." };
    block.from = from; block.until = until;
  }
  const bays = parseInt(r.bays, 10);
  if (bays > 0 && bays < cfg.bays) block.bays = bays; // todos los puestos = todo el taller
  const skip = Array.isArray(r.skip) ? [...new Set(r.skip)].filter((d) => isIso(d) && d >= r.date && (!blockEnd(block) || d <= blockEnd(block))).sort().slice(0, 100) : [];
  if (skip.length) block.skip = skip;
  return { block };
}

const joinY = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}`);
const shortHour = (h) => fmtHour(h % 24).replace(":00", "");
/** "lun 28 dic al sáb 2 ene" · "cada lunes y jueves" */
export function blockWhen(b) {
  const except = b.skip?.length ? `, menos ${joinY(b.skip.slice(0, 3).map(fmtDate))}${b.skip.length > 3 ? " y otros" : ""}` : "";
  const w = b.weekdays || [];
  const run = w.length > 2 && w[w.length - 1] - w[0] === w.length - 1; // días seguidos
  if (blockRepeats(b)) return `${run ? `de ${DIAS_LARGOS[w[0]]} a ${DIAS_LARGOS[w[w.length - 1]]}` : `cada ${joinY(w.map((d) => DIAS_LARGOS[d]))}`}${b.to ? `, hasta el ${fmtDate(b.to)}` : ""}${except}`;
  return `${fmtDate(b.date)}${b.to && b.to !== b.date ? ` al ${fmtDate(b.to)}` : ""}${except}`;
}
/** "todo el día" · "en la mañana" · "de 10 a.m. a 1 p.m." */
export const blockHoursText = (b) => (b.period === "morning" ? "en la mañana" : b.period === "afternoon" ? "en la tarde" : b.period === "hours" ? `de ${(b.from < 12) === (b.until < 12) ? shortHour(b.from).split(" ")[0] : shortHour(b.from)} a ${shortHour(b.until)}` : "todo el día");

export function occupancy(cfg, cells, appts = [], blocks = [], services = []) {
  const occ = new Map(cells.map((c) => [c.key, 0]));
  for (const a of appts) {
    if (/cancel/.test(a.status || "") || a.stage === "entregado") continue;
    const r = apptCellRange(cells, a, services);
    if (!r) continue;
    for (let i = r[0]; i < r[1]; i++) occ.set(cells[i].key, occ.get(cells[i].key) + 1);
  }
  if (blocks.length) for (const c of cells) occ.set(c.key, occ.get(c.key) + blockedBays(blocks, c.date, c.hour));
  return occ;
}

/** Cupos por día y hora de entrada para un trabajo de `needHours` horas. */
export function availability(cfg, { appts, blocks, services, fromDate, days = 14, needHours = 3, now = nowBogota() }) {
  const startDate = addDays(fromDate, -21); // incluir trabajos largos que empezaron antes
  const cells = buildCells(cfg, startDate, days + 51);
  const occ = occupancy(cfg, cells, appts, [], services);
  const all = blocks || [];
  // Para entrar cuenta cualquier bloqueo; para atravesarlo trabajando, solo los que no son una pausa corta
  const through = all.length ? cells.map((c) => blockedBays(all.filter((b) => !isPause(cfg, b, c.date)), c.date, c.hour)) : null;
  const need = Math.max(1, Math.min(60, Math.ceil(needHours)));
  const out = [];
  for (let d = 0; d < days; d++) {
    const date = addDays(fromDate, d);
    if (!isWorkDay(cfg, date)) continue;
    const o = cfg.open[weekday(date)];
    const slots = [];
    for (let h = o[0]; h < o[1]; h++) {
      if (date === now.date && h <= now.hour + 1) continue; // mínimo una hora de anticipación
      const i = cells.findIndex((c) => c.date === date && c.hour === h);
      if (i < 0) continue;
      let free = cfg.bays - occ.get(cells[i].key) - blockedBays(all, date, h);
      for (let k = i + 1; k < Math.min(cells.length, i + need); k++) free = Math.min(free, cfg.bays - occ.get(cells[k].key) - (through ? through[k] : 0));
      slots.push({ time: `${pad(h)}:00`, free: Math.max(0, free === -Infinity ? 0 : free) });
    }
    out.push({ date, slots });
  }
  return out;
}
