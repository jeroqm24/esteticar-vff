// Cupos del taller en el servidor: UNA sola fuente para la página, el panel y el bot de WhatsApp.
// Usa el mismo motor que el panel (src/lib/agenda.js): puestos configurados, días cerrados,
// festivos, trabajos de varios días y hora de entrega puesta a mano.
import { parseAgenda, availability, serviceHours, nowBogota, toISODate, hourOf, fmtDate, fmtHour, addDays } from '../../src/lib/agenda.js';
import { SERVICES } from '../../src/lib/constants.js';

export const BLOCKS_KEY = 'blocked_slots';
const AGENDA_FIELDS = 'id, date, time, service, duration_hours, delivery_at, stage, status, created_date';

export async function loadAgenda(db) {
  const { data, error } = await db.from('bot_config').select('value').eq('key', 'agenda').maybeSingle();
  if (error) throw error;
  return parseAgenda(data?.value);
}

export async function loadBlocks(db) {
  const { data, error } = await db.from('bot_config').select('value').eq('key', BLOCKS_KEY).maybeSingle();
  if (error) throw error; // sin esto, una falla de lectura abriría los días bloqueados
  let v = data?.value;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = []; } }
  return Array.isArray(v) ? v : [];
}

// Las fechas se guardan como texto ("martes, 8 de septiembre a las 15:30"), así que se filtra por creación.
export async function loadAgendaAppts(db) {
  const since = new Date(Date.now() - 240 * 86400000).toISOString();
  let { data, error } = await db.from('appointments').select(AGENDA_FIELDS)
    .gte('created_date', since).not('status', 'in', '("cancelada","cancelled")').order('created_date', { ascending: false });
  if (error && /delivery_at|stage/.test(error.message || '')) {
    ({ data, error } = await db.from('appointments').select('id, date, time, service, duration_hours, status, created_date')
      .gte('created_date', since).not('status', 'in', '("cancelada","cancelled")'));
  }
  if (error) throw error; // sin datos no se puede asegurar que el cupo esté libre
  return data || [];
}

export const hoursOf = (service, duration) => (Number(duration) > 0 ? Math.ceil(duration) : serviceHours(service, SERVICES));

/** Puestos libres para entrar ese día a esa hora con un trabajo de `hours` horas. */
export async function freeAt(db, date, time, hours, { excludeId = null, appts = null } = {}) {
  const [cfg, list, blocks] = await Promise.all([loadAgenda(db), appts ? appts : loadAgendaAppts(db), loadBlocks(db)]);
  const h = hourOf(time);
  if (!date || h == null) return 0;
  const day = availability(cfg, {
    appts: list.filter((a) => a.id !== excludeId), blocks, services: SERVICES,
    fromDate: date, days: 1, needHours: hours, now: { date: '0000-00-00', hour: 0 },
  })[0];
  const slot = day?.slots.find((x) => parseInt(x.time, 10) === h);
  return slot ? slot.free : 0; // día cerrado, festivo o fuera de horario = 0
}

/**
 * Después de guardar: si dos personas reservaron el mismo cupo al mismo tiempo, la que llegó de última
 * (fecha de creación y luego id) queda por encima de la capacidad. Devuelve true si esta cita sobra.
 */
export async function overbookedAfterInsert(db, inserted, settle = 350) {
  // Un respiro: si otra reserva se está guardando en este mismo instante, que alcance a verse
  if (settle) await new Promise((ok) => setTimeout(ok, settle));
  const appts = await loadAgendaAppts(db);
  const key = (a) => `${a.created_date || ''}|${a.id}`;
  const mine = key(inserted);
  const earlier = appts.filter((a) => a.id !== inserted.id && key(a) < mine);
  const date = toISODate(inserted.date, inserted.created_date);
  const free = await freeAt(db, date, inserted.time || '', hoursOf(inserted.service, inserted.duration_hours), { appts: earlier });
  return free < 1;
}

/** Texto para el bot: los primeros cupos reales de los próximos días hábiles. */
export async function availabilityText(db, { days = 7, hours = 3 } = {}) {
  const [cfg, appts, blocks] = await Promise.all([loadAgenda(db), loadAgendaAppts(db), loadBlocks(db)]);
  const today = nowBogota().date;
  const out = availability(cfg, { appts, blocks, services: SERVICES, fromDate: addDays(today, 1), days, needHours: hours });
  let blocksFree = 0;
  const parts = [], pretty = [];
  for (const d of out) {
    const morning = d.slots.find((s) => s.free > 0 && parseInt(s.time, 10) < 12);
    const afternoon = d.slots.find((s) => s.free > 0 && parseInt(s.time, 10) >= 12);
    if (!morning && !afternoon) continue;
    const p = [];
    if (morning) { p.push(`mañana desde las ${fmtHour(parseInt(morning.time, 10))}`); blocksFree++; }
    if (afternoon) { p.push(`tarde desde las ${fmtHour(parseInt(afternoon.time, 10))}`); blocksFree++; }
    parts.push(`${fmtDate(d.date)} (${d.date}): ${p.join(' o ')}`);
    pretty.push(`${fmtDate(d.date)}, ${p.join(' o ')}`);
  }
  return { text: parts.length ? parts.slice(0, 4).join(' | ') : 'agenda completa esta semana', availableBlocks: blocksFree, bays: cfg.bays, pretty: pretty.slice(0, 3).join('; ') };
}
