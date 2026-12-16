// api/appointments.js
// Admin endpoint: listar, actualizar y eliminar citas (incluyendo cancelaciones)

import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from './_lib/adminAuth.js';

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
  return Array.isArray(data?.value) ? data.value : [];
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

  // Evitar dobles envíos: misma persona, mismo día y hora → devolver la cita existente.
  const { data: dup } = await supabaseAdmin.from('appointments')
    .select('id, confirmation_code').eq('client_phone', phone).eq('date', date).eq('time', time)
    .not('status', 'in', '("cancelada","cancelled")').limit(1);
  if (dup?.length) return res.status(200).json({ id: dup[0].id, confirmation_code: dup[0].confirmation_code, duplicate: true });

  const row = {
    service, date, time,
    vehicle_type: str(b.vehicle_type, 20) || null,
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

  const admin = await requireAdmin(req, res, supabaseAdmin);
  if (!admin) return;

  // Delegar a sub-handlers cuando action lo requiere
  if (req.query.action === 'blocks') return handleBlocks(req, res);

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
    const ALLOWED = ['status', 'date', 'time', 'service', 'services', 'notes', 'traslado', 'pickup_option', 'pickup_price', 'total_amount', 'discount', 'client_name', 'client_phone', 'client_email', 'client_birthday', 'vehicle_type', 'vehicle_plate', 'duration_hours', 'origin', 'reminder_sent', 'price_display'];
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
    const ALLOWED_INSERT = ['service','vehicle_type','date','time','price_display','confirmation_code','client_name','client_phone','client_email','client_birthday','traslado','cedula','placa','status','channel','created_date','origin','lead_type','reminder_sent','pickup_option','pickup_price','total_amount','discount','duration_hours','services','notes'];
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
