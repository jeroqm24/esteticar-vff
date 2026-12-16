// api/appointments.js
// Admin endpoint: listar, actualizar y eliminar citas (incluyendo cancelaciones)

import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from './_lib/adminAuth.js';
import { parseAgenda, availability, estimateDelivery, serviceHours, nowBogota, addDays, toISODate, spanishDate } from '../src/lib/agenda.js';
import { SERVICES } from '../src/lib/constants.js';

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY
);

const TELEGRAM_TOKEN   = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

const parsePrice  = (s) => { const n = parseInt((s || '').replace(/[^0-9]/g, ''), 10); return isNaN(n) ? 0 : n; };
const trasladoCost = (t) => {
  if (!t || t === 'sin traslado' || t === 'no_proporcionado') return 0;
  if (/recogida y entrega/i.test(t)) return 9000;
  if (/recogida|entrega/i.test(t)) return 7000;
  return 0;
};
const formatCOP = (n) => '$' + n.toLocaleString('es-CO');

const notifyManualBooking = async (row, drivers) => {
  if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) return;
  const svcPrice  = parsePrice(row.price_display);
  const traslado  = trasladoCost(row.traslado);
  const total     = svcPrice + traslado;
  const phone     = row.client_phone || '—';
  const hora      = row.time ? `· ${row.time}` : '';
  const hasTraslado = traslado > 0;

  let trasladoLines = '';
  if (hasTraslado) {
    trasladoLines = `\n🚗 Traslado: ${row.traslado}`;
    if (drivers.length > 0) trasladoLines += `\n👨‍✈️ Conductor: ${drivers.join(' o ')}`;
  }

  let valorLines = hasTraslado
    ? `\n💳 Servicio: ${row.price_display}\n🚐 Traslado: + ${formatCOP(traslado)}\n💰 TOTAL: ${formatCOP(total)}`
    : `\n💰 Valor: ${row.price_display || '—'}`;

  const msg = `🔥 *¡NUEVA CITA CONFIRMADA!*\n\n` +
    `👤 *${row.client_name || 'Sin nombre'}*\n` +
    `📱 ${phone} · ${row.channel === 'web' ? 'Página web' : 'Panel Admin'}\n` +
    `✂️ ${row.service}\n` +
    `📅 ${row.date || '—'} ${hora}` +
    trasladoLines +
    valorLines +
    `\n\n📋 https://esteticar-vff.vercel.app/admin`;

  try {
    await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: msg, parse_mode: 'Markdown' }),
    });
  } catch (_) {}
};

// Bloqueos de agenda — guardados en bot_config key='blocked_slots' como array JSON
const BLOCKS_KEY = 'blocked_slots';

const getBlocks = async () => {
  const { data } = await supabaseAdmin.from('bot_config').select('value').eq('key', BLOCKS_KEY).single();
  let v = data?.value;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = []; } }
  return Array.isArray(v) ? v : [];
};

const saveBlocks = async (blocks) => {
  const { error } = await supabaseAdmin.from('bot_config')
    .upsert({ key: BLOCKS_KEY, value: blocks }, { onConflict: 'key' });
  return error;
};

const handleBlocks = async (req, res) => {
  if (req.method === 'GET') {
    const today = new Date().toISOString().slice(0, 10);
    const all = await getBlocks();
    const active = all.filter(b => b.date >= today).sort((a, b) => a.date.localeCompare(b.date));
    return res.status(200).json(active);
  }
  if (req.method === 'POST') {
    const { date, period, reason } = req.body || {};
    if (!date || !period) return res.status(400).json({ error: 'date y period son requeridos' });
    if (!['morning', 'afternoon', 'full'].includes(period))
      return res.status(400).json({ error: 'period debe ser morning, afternoon o full' });
    const all = await getBlocks();
    if (all.some(b => b.date === date && b.period === period))
      return res.status(409).json({ error: 'Ya existe un bloqueo para esa fecha y franja' });
    const newBlock = { id: crypto.randomUUID(), date, period, reason: reason || null, created_at: new Date().toISOString() };
    const err = await saveBlocks([...all, newBlock]);
    if (err) return res.status(500).json({ error: err.message });
    return res.status(201).json(newBlock);
  }
  if (req.method === 'DELETE') {
    const { id } = req.body || {};
    if (!id) return res.status(400).json({ error: 'id es requerido' });
    const all = await getBlocks();
    const err = await saveBlocks(all.filter(b => b.id !== id));
    if (err) return res.status(500).json({ error: err.message });
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ error: 'Method not allowed' });
};


// ─── Reserva pública desde la página web (sin sesión) ───────────────
// Solo acepta campos conocidos y cortos; el estado, canal y código los pone el servidor.
const BOGOTA_TODAY = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => 'WEB-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => REF_CHARS[b % REF_CHARS.length]).join('');


// ─── Agenda: puestos de trabajo, cupos y "Mi carro" ─────────────────
const AGENDA_KEY = 'agenda';
const getAgenda = async () => {
  const { data } = await supabaseAdmin.from('bot_config').select('value').eq('key', AGENDA_KEY).maybeSingle();
  return parseAgenda(data?.value);
};
const AGENDA_FIELDS = 'id, date, time, service, duration_hours, delivery_at, stage, status, created_date';
// Las fechas se guardan como texto ("martes, 8 de septiembre a las 15:30"), así que se filtra por creación.
const loadAgendaAppts = async () => {
  const since = new Date(Date.now() - 240 * 86400000).toISOString();
  let { data, error } = await supabaseAdmin.from('appointments').select(AGENDA_FIELDS)
    .gte('created_date', since).not('status', 'in', '("cancelada","cancelled")');
  if (error && /delivery_at|stage/.test(error.message || '')) {
    // Falta correr el SQL de la agenda: calcular solo con la duración del servicio.
    ({ data } = await supabaseAdmin.from('appointments').select('id, date, time, service, duration_hours, status, created_date')
      .gte('created_date', since).not('status', 'in', '("cancelada","cancelled")'));
  }
  return data || [];
};
const freeAt = async (date, time, hours) => {
  const cfg = await getAgenda();
  const [appts, blocks] = await Promise.all([loadAgendaAppts(), getBlocks()]);
  const day = availability(cfg, { appts, blocks, services: SERVICES, fromDate: date, days: 1, needHours: hours, now: { date: '0000-00-00', hour: 0 } })[0];
  const slot = day?.slots.find((x) => x.time.slice(0, 2) === String(time).padStart(5, '0').slice(0, 2));
  return slot ? slot.free : 0;
};

// Cupos públicos: solo día, hora y cuántos puestos libres. Nunca datos de clientes.
const handleAvailability = async (req, res) => {
  const hours = Math.max(1, Math.min(60, parseInt(req.query.hours, 10) || 3));
  const days = Math.max(1, Math.min(31, parseInt(req.query.days, 10) || 14));
  const cfg = await getAgenda();
  const today = nowBogota().date;
  const [appts, blocks] = await Promise.all([loadAgendaAppts(), getBlocks()]);
  const out = availability(cfg, { appts, blocks, services: SERVICES, fromDate: today, days, needHours: hours });
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ bays: cfg.bays, open: cfg.open, days: out });
};

// Página "Mi carro": el cliente entra con su enlace privado y ve estado, entrega y cámara.
const handleTrack = async (req, res) => {
  const token = String(req.query.token || '');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return res.status(404).json({ error: 'Enlace no válido' });
  const { data: a, error } = await supabaseAdmin.from('appointments')
    .select('client_name, service, vehicle_type, placa, date, time, duration_hours, delivery_at, stage, status, bay, created_date')
    .eq('tracking_token', token).maybeSingle();
  if (error || !a || /cancel/.test(a.status || '')) return res.status(404).json({ error: 'Enlace no válido' });
  const cfg = await getAgenda();
  let delivery = a.delivery_at ? { date: a.delivery_at.slice(0, 10), time: a.delivery_at.slice(11, 16) } : null;
  const isoDate = toISODate(a.date, a.created_date);
  if (!delivery && isoDate) delivery = estimateDelivery(cfg, isoDate, a.time, Number(a.duration_hours) || serviceHours(a.service, SERVICES));
  const stage = a.stage || 'agendado';
  const live = (stage === 'recibido' || stage === 'en_proceso') && a.bay && cfg.cameras?.[a.bay] ? cfg.cameras[a.bay] : null;
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    name: String(a.client_name || '').split(/\s+/)[0],
    service: a.service, vehicle: a.vehicle_type, plate: a.placa ? String(a.placa).slice(-3).padStart(String(a.placa).length, '•') : null,
    date: isoDate, time: a.time, delivery, stage, bay: a.bay || null, camera: live,
  });
};

const handleAgendaConfig = async (req, res) => {
  if (req.method === 'GET') return res.status(200).json(await getAgenda());
  if (req.method === 'PUT') {
    const cfg = parseAgenda(req.body || {});
    const { error } = await supabaseAdmin.from('bot_config').upsert({ key: AGENDA_KEY, value: JSON.stringify(cfg) }, { onConflict: 'key' });
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(cfg);
  }
  return res.status(405).json({ error: 'Method not allowed' });
};

const handlePublicBooking = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const b = req.body || {};
  const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const service = str(b.service, 300);
  const name = str(b.client_name, 80);
  const phone = str(b.client_phone, 30).replace(/[^\d+ ]/g, '');
  const date = str(b.date, 10);
  const time = str(b.time, 8);
  if (!service || name.length < 2 || phone.replace(/\D/g, '').length < 7 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(time)) {
    return res.status(400).json({ error: 'Faltan datos de la reserva' });
  }
  const today = BOGOTA_TODAY();
  const max = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
  if (date < today || date > max) return res.status(400).json({ error: 'Fecha no disponible' });

  // Mismo formato que usa el bot ("jueves, 17 de diciembre de 2026 a las 9:00 a.m.") para recordatorios y admin
  const dateText = spanishDate(date, time);

  // Evitar dobles envíos: misma persona, mismo día y hora → devolver la cita existente.
  const { data: dup } = await supabaseAdmin.from('appointments')
    .select('id, confirmation_code').eq('client_phone', phone).eq('date', dateText)
    .not('status', 'in', '("cancelada","cancelled")').limit(1);
  if (dup?.length) return res.status(200).json({ id: dup[0].id, confirmation_code: dup[0].confirmation_code, duplicate: true });

  // Que el puesto siga libre (otra persona pudo reservar al mismo tiempo)
  const hoursNeeded = serviceHours(service, SERVICES);
  if ((await freeAt(date, time, hoursNeeded)) < 1) return res.status(409).json({ error: 'Ese horario se acaba de ocupar. Elige otro, por favor.' });

  const row = {
    service, date: dateText, time,
    vehicle_type: str(b.vehicle_type, 20) || null,
    placa: str(b.placa, 10).toUpperCase() || null,
    duration_hours: hoursNeeded,
    price_display: str(b.price_display, 40) || null,
    traslado: str(b.traslado, 80) || null,
    client_name: name,
    client_phone: phone,
    confirmation_code: newCode(),
    status: 'confirmada',
    channel: 'web',
    origin: 'Web',
    created_date: new Date().toISOString(),
  };
  if (b.attribution && typeof b.attribution === 'object' && JSON.stringify(b.attribution).length < 3000) row.attribution = b.attribution;

  let { data: inserted, error } = await supabaseAdmin.from('appointments').insert(row).select().single();
  if (error && row.attribution && /attribution/i.test(error.message || '')) {
    delete row.attribution;
    ({ data: inserted, error } = await supabaseAdmin.from('appointments').insert(row).select().single());
  }
  if (error) {
    console.error('WEB BOOKING ERROR:', error.message);
    return res.status(500).json({ error: 'No pudimos guardar la reserva' });
  }
  try {
    const { data: cfg } = await supabaseAdmin.from('bot_config').select('pickup_team').single();
    const drivers = (cfg?.pickup_team || []).filter(m => m.active).map(m => m.name);
    await notifyManualBooking(inserted, drivers);
  } catch (_) {}
  return res.status(201).json({ id: inserted.id, confirmation_code: inserted.confirmation_code });
};

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  // Reserva pública desde la página (no requiere sesión)
  if (req.query.action === 'book') return handlePublicBooking(req, res);
  if (req.query.action === 'availability') return handleAvailability(req, res);
  if (req.query.action === 'track') return handleTrack(req, res);

  const admin = await requireAdmin(req, res, supabaseAdmin);
  if (!admin) return;

  // Delegar a sub-handlers cuando action lo requiere
  if (req.query.action === 'blocks') return handleBlocks(req, res);
  if (req.query.action === 'agenda-config') return handleAgendaConfig(req, res);

  // GET: listar citas (con filtro de status opcional)
  if (req.method === 'GET') {
    const { status, limit = '100' } = req.query || {};
    let query = supabaseAdmin
      .from('appointments')
      .select('*')
      .order('created_date', { ascending: false })
      .limit(parseInt(limit));
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data || []);
  }

  // PATCH: actualizar campos de una cita (whitelist only)
  if (req.method === 'PATCH') {
    const { id, confirmation_code, updates } = req.body || {};
    if ((!id && !confirmation_code) || !updates) return res.status(400).json({ error: 'Missing fields' });
    const ALLOWED = ['status', 'date', 'time', 'service', 'services', 'notes', 'traslado', 'pickup_option', 'pickup_price', 'total_amount', 'discount', 'client_name', 'client_phone', 'client_email', 'client_birthday', 'vehicle_type', 'vehicle_plate', 'duration_hours', 'origin', 'reminder_sent', 'price_display', 'delivery_at', 'stage', 'bay', 'tracking_token', 'placa'];
    const safe = Object.fromEntries(Object.entries(updates).filter(([k]) => ALLOWED.includes(k)));
    if (Object.keys(safe).length === 0) return res.status(400).json({ error: 'No valid fields' });
    let query = supabaseAdmin.from('appointments').update(safe);
    query = id ? query.eq('id', id) : query.eq('confirmation_code', confirmation_code);
    const { error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ ok: true });
  }

  // POST: crear cita nueva desde el panel admin
  if (req.method === 'POST') {
    const body = req.body || {};
    if (!body.service) return res.status(400).json({ error: 'Missing service' });
    const ALLOWED_INSERT = ['service','vehicle_type','date','time','price_display','confirmation_code','client_name','client_phone','client_email','client_birthday','traslado','cedula','placa','status','channel','created_date','origin','lead_type','reminder_sent','pickup_option','pickup_price','total_amount','discount','duration_hours','services','notes','delivery_at','stage','bay','tracking_token','attribution'];
    const row = Object.fromEntries(Object.entries(body).filter(([k, v]) => ALLOWED_INSERT.includes(k) && v != null));
    if (row.client_birthday && String(row.client_birthday).trim().length < 3) delete row.client_birthday;
    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('appointments')
      .insert(row)
      .select()
      .single();
    if (insertErr) {
      console.error('APPT INSERT ERROR:', JSON.stringify(insertErr), 'ROW:', JSON.stringify(row));
      return res.status(500).json({ error: insertErr.message });
    }

    // Notificar Telegram — await para que Vercel no corte la función antes de que el fetch complete
    try {
      const { data: cfg } = await supabaseAdmin.from('bot_config').select('pickup_team').single();
      const drivers = (cfg?.pickup_team || []).filter(m => m.active).map(m => m.name);
      await notifyManualBooking(inserted, drivers);
    } catch (_) {}

    return res.status(201).json(inserted);
  }

  // DELETE: eliminar solo esta cita (sin cascade)
  if (req.method === 'DELETE') {
    const { confirmation_code, id } = req.body || {};
    if (!confirmation_code && !id) return res.status(400).json({ error: 'Missing id or confirmation_code' });

    try {
      const field = id ? 'id' : 'confirmation_code';
      const value = id || confirmation_code;
      const { error } = await supabaseAdmin
        .from('appointments')
        .delete()
        .eq(field, value);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    } catch (e) {
      console.error('[DELETE appointment]', e);
      return res.status(500).json({ error: e.message || 'Delete failed' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
