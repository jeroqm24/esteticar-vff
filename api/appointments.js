// api/appointments.js
// Admin endpoint: listar, actualizar y eliminar citas (incluyendo cancelaciones)

import { createClient } from '@supabase/supabase-js';
import { requireAdmin, getConfigAdmins, ADMINS_KEY } from './_lib/adminAuth.js';
import { sendReservaMsg, ensureTemplates, templateStatus, checkWaba } from './_lib/wa.js';
import { sendPurchase, browserSignals } from './_lib/meta.js';
import { readReceipt, checkReceipt } from './_lib/receipt.js';
import { parseAgenda, availability, estimateDelivery, serviceHours, nowBogota, addDays, toISODate, spanishDate, hourOf, cleanBlock, blockEnd, blockHours } from '../src/lib/agenda.js';
import { SERVICES, priceOn, sizeOf } from '../src/lib/constants.js';
import { freeAt as freeAtShared, overbookedAfterInsert, hoursOf, loadAgenda, loadAgendaAppts, loadBlocks } from './_lib/cupos.js';
import { getPickupTeam, savePickupTeam, activeDrivers, pickupNote } from './_lib/equipo.js';
import { loyaltyCard, loyaltyByPhone, phoneKey, isRedeemed, LOYALTY } from '../src/lib/loyalty.js';

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY
);

const TELEGRAM_TOKEN   = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

const parsePrice  = (s) => { const n = parseInt((s || '').replace(/[^0-9]/g, ''), 10); return isNaN(n) ? 0 : n; };
const trasladoCost = (t) => {
  if (!t || t === 'sin traslado' || t === 'no_proporcionado' || /gratis/i.test(t)) return 0;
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
    (row.deposit_amount ? `\n💳 Anticipo: ${formatCOP(row.deposit_amount)} · ${row.receipt_path ? 'comprobante por revisar' : 'sin comprobante'}` : '') +
    (row.address ? `\n📍 ${row.address}` : '') +
    (row.deposit_amount ? `\n\n👉 Revisa en https://www.esteticarmanizales.com/hoy` : '') +
    `\n\n📋 https://esteticar-vff.vercel.app/admin`;

  const send = (body) => fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, ...body }),
  });
  try {
    const r = await send({ text: msg, parse_mode: 'Markdown' });
    // Un nombre o dirección con _ o * daña el formato y Telegram rechaza el aviso: se manda sin formato
    if (!r.ok) await send({ text: msg.replace(/\*/g, '') });
  } catch (_) {}
};

// Bloqueos de agenda — guardados en bot_config key='blocked_slots' como array JSON
const BLOCKS_KEY = 'blocked_slots';

const readBlocks = async () => {
  const { data, error } = await supabaseAdmin.from('bot_config').select('value').eq('key', BLOCKS_KEY).maybeSingle();
  if (error) throw error;
  let v = data?.value;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = []; } }
  return Array.isArray(v) ? v : [];
};
const getBlocks = () => readBlocks().catch(() => []);

const saveBlocks = async (blocks) => {
  const { error } = await supabaseAdmin.from('bot_config')
    .upsert({ key: BLOCKS_KEY, value: blocks }, { onConflict: 'key' });
  return error;
};

// Bloqueos del panel: un día, un rango, unas horas, cada semana, o solo algunos puestos.
const handleBlocks = async (req, res) => {
  const body = req.body || {};
  const write = req.method === 'POST' || req.method === 'PUT';
  let all, cfg;
  // Si no se pudo leer la lista, no se guarda nada: guardar encima borraría los demás bloqueos.
  try { [all, cfg] = await Promise.all([readBlocks(), write ? getAgenda() : null]); } catch { return res.status(503).json({ error: 'No pudimos leer los bloqueos. Intenta de nuevo.' }); }
  if (req.method === 'GET') {
    const today = nowBogota().date;
    return res.status(200).json(all.filter((b) => !blockEnd(b) || blockEnd(b) >= today).sort((a, b) => a.date.localeCompare(b.date)));
  }
  if (write) {
    const { block, error } = cleanBlock(body, cfg);
    if (error) return res.status(400).json({ error });
    // El panel pone el id para no esperar. Si el mismo envío llega dos veces (red floja), no se duplica.
    const own = req.method === 'POST' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(body.id || '') ? body.id : null;
    const again = own && all.find((b) => b.id === own);
    if (again) return res.status(200).json(again);
    const old = req.method === 'PUT' ? all.find((b) => b.id === body.id) : null;
    if (req.method === 'PUT' && !old) return res.status(404).json({ error: 'Ese bloqueo ya no existe.' });
    const key = (b) => JSON.stringify([b.date, blockEnd(b), blockHours(b), b.weekdays || [], b.bays || 0]);
    if (all.some((b) => b.id !== old?.id && key(b) === key(block))) return res.status(409).json({ error: 'Ese horario ya está bloqueado.' });
    const saved = { id: old?.id || own || crypto.randomUUID(), ...block, created_at: old?.created_at || new Date().toISOString() };
    const err = await saveBlocks(old ? all.map((b) => (b.id === old.id ? saved : b)) : [...all, saved]);
    if (err) return res.status(500).json({ error: err.message });
    return res.status(old ? 200 : 201).json(saved);
  }
  if (req.method === 'DELETE') {
    if (!body.id) return res.status(400).json({ error: 'id es requerido' });
    const err = await saveBlocks(all.filter((b) => b.id !== body.id));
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
const freeAt = (date, time, hours, opts) => freeAtShared(supabaseAdmin, date, time, hours, opts);

// Panel: ¿esta cita cabe? Devuelve el aviso si no cabe, o null.
const panelSlotFull = async (a, excludeId) => {
  const iso = toISODate(a.date, a.created_date);
  const time = a.time || (hourOf(String(a.date || '').split(/a las/i)[1]) != null ? `${hourOf(String(a.date).split(/a las/i)[1])}:00` : null);
  if (!iso || !time) return null; // sin fecha u hora clara no se puede comparar
  const free = await freeAt(iso, time, hoursOf(a.service, a.duration_hours), { excludeId });
  return free < 1 ? 'Ese horario ya está lleno (o el taller está cerrado): se cruzaría con otra cita.' : null;
};

// Cupos públicos: solo día, hora y cuántos puestos libres. Nunca datos de clientes.
const handleAvailability = async (req, res) => {
  const hours = Math.max(1, Math.min(60, parseInt(req.query.hours, 10) || 3));
  const days = Math.max(1, Math.min(31, parseInt(req.query.days, 10) || 14));
  const today = nowBogota().date;
  res.setHeader('Cache-Control', 'no-store');
  let cfg, appts, blocks;
  // Si algo no se pudo leer, no se inventan cupos: la página reintenta sola
  try { [cfg, appts, blocks] = await Promise.all([loadAgenda(supabaseAdmin), loadAgendaAppts(supabaseAdmin), loadBlocks(supabaseAdmin)]); }
  catch (e) { console.error('[cupos]', e?.message); return res.status(503).json({ error: 'No pudimos leer los cupos. Intenta de nuevo.' }); }
  const find = (n) => availability(cfg, { appts, blocks, services: SERVICES, fromDate: today, days: n, needHours: hours });
  let out = find(days);
  // Vacaciones largas: si no queda nada en estos días, se buscan las primeras fechas libres más adelante
  if (!out.some((d) => d.slots.some((x) => x.free > 0))) out = find(75).filter((d) => d.slots.some((x) => x.free > 0)).slice(0, 14);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ bays: cfg.bays, open: cfg.open, days: out });
};

// ─── Tarjeta de fidelidad: se calcula siempre de las citas, nunca se guarda un contador ──
const LOY_FIELDS = 'id, client_phone, channel, stage, status, date, created_date, attribution';
const isoOfAppt = (a) => toISODate(a.date, a.created_date);
const apptsOfPhone = async (phone) => {
  const p10 = phoneKey(phone);
  if (p10.length < 7) return [];
  const { data, error } = await supabaseAdmin.from('appointments').select(LOY_FIELDS).like('client_phone', `%${p10.slice(-7)}%`);
  if (error) throw error;
  return (data || []).filter((a) => phoneKey(a.client_phone) === p10);
};
const cardOfPhone = async (phone) => loyaltyCard(await apptsOfPhone(phone), isoOfAppt);
const allCards = async () => {
  const { data, error } = await supabaseAdmin.from('appointments').select(LOY_FIELDS).gte('created_date', '2026-11-01');
  if (error) throw error;
  return loyaltyByPhone(data || [], isoOfAppt);
};

// Usar (o devolver) el premio de la tarjeta en una cita. Se valida aquí, no en el navegador.
const handleLoyaltyRedeem = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { id, undo } = req.body || {};
  const { data: a } = await supabaseAdmin.from('appointments').select(LOY_FIELDS).eq('id', id).maybeSingle();
  if (!a) return res.status(404).json({ error: 'Esa cita ya no existe' });
  const attribution = { ...(a.attribution || {}) };
  if (undo) {
    if (!isRedeemed(a)) return res.status(200).json({ ok: true });
    delete attribution.loyalty;
  } else {
    if (isRedeemed(a)) return res.status(200).json({ ok: true });
    if (/cancel/i.test(a.status || '')) return res.status(400).json({ error: 'La cita está cancelada' });
    // Simula la tarjeta con el premio aplicado: debe alcanzar
    const mine = (await apptsOfPhone(a.client_phone)).map((x) => (x.id === a.id ? { ...x, attribution: { ...attribution, loyalty: { redeemed: true } } } : x));
    const card = loyaltyCard(mine, isoOfAppt);
    if (card.used > card.earned) return res.status(409).json({ error: 'Este cliente todavía no tiene el premio disponible' });
    attribution.loyalty = { redeemed: true, reward: LOYALTY.reward, value: LOYALTY.rewardValue, at: new Date().toISOString() };
  }
  const { error } = await supabaseAdmin.from('appointments').update({ attribution }).eq('id', a.id);
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ ok: true, loyalty: await cardOfPhone(a.client_phone) });
};

// Página "Mi carro": el cliente entra con su enlace privado y ve estado, entrega y su tarjeta.
const handleTrack = async (req, res) => {
  const token = String(req.query.token || '');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return res.status(404).json({ error: 'Enlace no válido' });
  const { data: a, error } = await supabaseAdmin.from('appointments')
    .select('client_name, client_phone, service, vehicle_type, placa, date, time, duration_hours, delivery_at, stage, status, bay, created_date')
    .eq('tracking_token', token).maybeSingle();
  if (error || !a || /cancel/.test(a.status || '')) return res.status(404).json({ error: 'Enlace no válido' });
  const cfg = await getAgenda();
  let delivery = a.delivery_at ? { date: a.delivery_at.slice(0, 10), time: a.delivery_at.slice(11, 16) } : null;
  const isoDate = toISODate(a.date, a.created_date);
  if (!delivery && isoDate) delivery = estimateDelivery(cfg, isoDate, a.time, Number(a.duration_hours) || serviceHours(a.service, SERVICES));
  const stage = a.stage || 'agendado';
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    name: String(a.client_name || '').split(/\s+/)[0],
    service: a.service, vehicle: a.vehicle_type, plate: a.placa ? String(a.placa).slice(-3).padStart(String(a.placa).length, '•') : null,
    date: isoDate, time: a.time, delivery, stage, bay: a.bay || null,
    loyalty: await cardOfPhone(a.client_phone).catch(() => null),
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

// ─── Pagos: datos de la cuenta y anticipo ───────────────────────────
const PAGOS_KEY = 'pagos';
const DEFAULT_PAGOS = { nequi: '3117480122', breb: '@3117480122', bancolombia: '86030352078', holder: '', deposit_pct: 10 };
const getPagos = async () => {
  const { data } = await supabaseAdmin.from('bot_config').select('value').eq('key', PAGOS_KEY).maybeSingle();
  let v = data?.value;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = {}; } }
  v = v && typeof v === 'object' ? v : {};
  // Si aún no se han guardado desde "Hoy" → Ajustes, se usan las cuentas del negocio.
  const d = DEFAULT_PAGOS;
  return {
    nequi: v.nequi ?? d.nequi, breb: v.breb ?? d.breb, bancolombia: v.bancolombia ?? d.bancolombia,
    holder: v.holder ?? d.holder, deposit_pct: Number(v.deposit_pct) || d.deposit_pct,
  };
};
const handlePaymentInfo = async (req, res) => {
  if (req.method === 'GET') { res.setHeader('Cache-Control', 'no-store'); return res.status(200).json(await getPagos()); }
  return res.status(405).json({ error: 'Method not allowed' });
};
const savePaymentInfo = async (req, res) => {
  const b = req.body || {};
  const clean = (v, n) => String(v || '').trim().slice(0, n);
  const v = { nequi: clean(b.nequi, 30), breb: clean(b.breb, 60), bancolombia: clean(b.bancolombia, 30), holder: clean(b.holder, 80), deposit_pct: Math.min(100, Math.max(0, parseInt(b.deposit_pct, 10) || 10)) };
  const { error } = await supabaseAdmin.from('bot_config').upsert({ key: PAGOS_KEY, value: JSON.stringify(v) }, { onConflict: 'key' });
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json(v);
};

/** Valor del servicio calculado en el servidor con el catálogo (no se confía en el navegador). */
const priceFromCatalog = (ids, vehicle) => {
  const size = sizeOf(vehicle);
  let total = 0, quote = false; const names = [];
  for (const id of Array.isArray(ids) ? ids.slice(0, 10) : []) {
    const s = SERVICES.find((x) => x.id === id);
    if (!s) continue;
    names.push(s.name);
    if (s.cotizacion) { quote = true; continue; }
    total += priceOn(s, size);
  }
  return { total, names, quote };
};

const RECEIPT_RE = /^web\/\d{4}-\d{2}\/[A-Za-z0-9]{16,40}\.(jpg|jpeg|png|webp|heic|pdf)$/;
// Enlace de subida de un solo uso para el comprobante (bucket privado "comprobantes").
const handleReceiptUrl = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const ext = String(req.body?.ext || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!['jpg', 'jpeg', 'png', 'webp', 'heic', 'pdf'].includes(ext)) return res.status(400).json({ error: 'Sube una foto o un PDF del comprobante' });
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(20)), (x) => REF_CHARS[x % REF_CHARS.length]).join('');
  const path = `web/${BOGOTA_TODAY().slice(0, 7)}/${rand}.${ext}`;
  let { data, error } = await supabaseAdmin.storage.from('comprobantes').createSignedUploadUrl(path);
  if (error && /not found|bucket/i.test(error.message || '')) {
    // Primera vez: crear la carpeta privada de comprobantes
    await supabaseAdmin.storage.createBucket('comprobantes', { public: false, fileSizeLimit: 8 * 1024 * 1024, allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'] });
    ({ data, error } = await supabaseAdmin.storage.from('comprobantes').createSignedUploadUrl(path));
  }
  if (error) { console.error('[receipt-url]', error.message); return res.status(500).json({ error: 'No pudimos preparar la subida' }); }
  return res.status(200).json({ path: data.path, token: data.token });
};

const handlePublicBooking = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const b = req.body || {};
  const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const vehicle = str(b.vehicle_type, 20) || null;
  const catalog = priceFromCatalog(b.service_ids, vehicle);
  const service = catalog.names.length ? catalog.names.join(' + ') : str(b.service, 300);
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
  const nowB = nowBogota();
  if (date === nowB.date && (hourOf(time) ?? 0) <= nowB.hour + 1) return res.status(409).json({ error: 'Esa hora ya pasó o está muy cerca. Elige otra, por favor.' });

  // Mismo formato que usa el bot ("jueves, 17 de diciembre de 2026 a las 9:00 a.m.") para recordatorios y admin
  const dateText = spanishDate(date, time);

  // Evitar dobles envíos: misma persona, mismo servicio, día y hora → devolver la cita existente.
  const { data: dup } = await supabaseAdmin.from('appointments')
    .select('id, confirmation_code').eq('client_phone', phone).eq('date', dateText).eq('service', service)
    .not('status', 'in', '("cancelada","cancelled")').limit(1);
  if (dup?.length) return res.status(200).json({ id: dup[0].id, confirmation_code: dup[0].confirmation_code, duplicate: true });

  // Que el puesto siga libre (otra persona pudo reservar al mismo tiempo)
  const hoursNeeded = serviceHours(service, SERVICES);
  let free;
  try { free = await freeAt(date, time, hoursNeeded); }
  catch (e) { console.error('[book] cupos', e?.message); return res.status(503).json({ error: 'No pudimos guardar tu reserva. Intenta de nuevo.' }); }
  if (free < 1) return res.status(409).json({ error: 'Ese horario se acaba de ocupar. Elige otro, por favor.' });

  const pagos = await getPagos();
  const serviceValue = catalog.total || null;
  const deposit = serviceValue ? Math.round((serviceValue * pagos.deposit_pct) / 100) : null;
  const receipt = RECEIPT_RE.test(str(b.receipt_path, 120)) ? str(b.receipt_path, 120) : null;
  // Sin comprobante del anticipo no hay reserva (si hay cuentas configuradas para pagarlo)
  if (!receipt && deposit && (pagos.nequi || pagos.breb || pagos.bancolombia)) return res.status(400).json({ error: 'Falta el comprobante del anticipo' });
  const pickupLabel = str(b.traslado, 80);
  const needsAddress = /recog|entreg/i.test(pickupLabel) && !/traigo y recojo/i.test(pickupLabel);

  const row = {
    service, date: dateText, time,
    vehicle_type: vehicle,
    placa: str(b.placa, 10).toUpperCase() || null,
    duration_hours: hoursNeeded,
    price_display: serviceValue ? '$' + serviceValue.toLocaleString('es-CO') + (catalog.quote ? ' + cotización' : '') : (catalog.names.length ? 'A cotizar' : str(b.price_display, 40) || null),
    // Por la web la recogida y la entrega son gratis
    traslado: pickupLabel ? (needsAddress ? `${pickupLabel} · gratis (web)` : pickupLabel) : 'sin traslado',
    client_name: name,
    client_phone: phone,
    confirmation_code: newCode(),
    status: 'confirmada',
    channel: 'web',
    origin: 'Web',
    created_date: new Date().toISOString(),
    service_value: serviceValue,
    deposit_amount: deposit,
    payment_status: receipt ? 'por_revisar' : 'pendiente',
    receipt_path: receipt,
    address: needsAddress ? (str(b.address, 200) || null) : null,
  };
  if (b.attribution && typeof b.attribution === 'object' && JSON.stringify(b.attribution).length < 3000) row.attribution = { ...b.attribution };
  // Navegador del cliente (lo pide Meta para atribuir la venta web al anuncio)
  row.attribution = { ...(row.attribution || {}), meta: browserSignals(req, b.attribution || {}) };
  delete row.attribution.fbc; delete row.attribution.fbp; delete row.attribution.page_url;

  // Si falta correr el SQL nuevo, quitar las columnas que no existan y guardar igual.
  let inserted, error;
  for (let i = 0; i < 20; i++) {
    ({ data: inserted, error } = await supabaseAdmin.from('appointments').insert(row).select().single());
    const missing = error && /column/i.test(error.message || '') && (error.message.match(/'([a-z_]+)' column/) || [])[1];
    if (!missing || !(missing in row)) break;
    console.warn('[book] falta la columna', missing, '(corre el SQL nuevo)');
    delete row[missing];
  }
  if (error) {
    console.error('WEB BOOKING ERROR:', error.message);
    return res.status(500).json({ error: 'No pudimos guardar la reserva' });
  }
  // Dos personas pudieron tomar el último puesto en el mismo segundo: se queda quien llegó primero
  try {
    if (await overbookedAfterInsert(supabaseAdmin, inserted)) {
      await supabaseAdmin.from('appointments').delete().eq('id', inserted.id);
      return res.status(409).json({ error: 'Ese horario se acaba de ocupar. Elige otro, por favor.' });
    }
  } catch (e) { console.error('[book] verificación de cupo', e?.message); }
  try {
    const drivers = activeDrivers(await getPickupTeam(supabaseAdmin));
    await notifyManualBooking({ ...inserted, deposit_amount: deposit, receipt_path: receipt, address: needsAddress ? (str(b.address, 200) || null) : null }, drivers);
  } catch (_) {}
  // Tarjeta de fidelidad: el cliente la ve apenas reserva (esta reserva cuenta como sello por llegar)
  const loyalty = await cardOfPhone(phone).catch(() => null);
  return res.status(201).json({ id: inserted.id, confirmation_code: inserted.confirmation_code, deposit, service_value: serviceValue, loyalty });
};

const whenText = (a) => {
  const iso = toISODate(a.date, a.created_date);
  if (!iso) return String(a.date || '');
  const t = spanishDate(iso, a.time || '08:00');
  return t.replace(/ de \d{4}/, '');
};
const SITE_URL = process.env.SITE_URL || 'https://www.esteticarmanizales.com';

// Comprobante después de reservar (como un pedido "esperando comprobante"): el cliente lo adjunta
// con el código de su reserva y su celular. Se puede hacer al momento o más tarde.
const cop = (n) => '$' + Number(n || 0).toLocaleString('es-CO');
// "Pagó $49.000 de $49.000 · pagó todo" / "Pagó $4.900 de $49.000 · falta $44.100 al entregar"
const moneyLine = (paid, total) => {
  const p = Number(paid) || 0, t = Number(total) || 0;
  if (!t) return `Pagó ${cop(p)}`;
  return p >= t ? `Pagó ${cop(p)} de ${cop(t)} · pagó todo` : `Pagó ${cop(p)} de ${cop(t)} · falta ${cop(t - p)} al entregar`;
};

const handleAttachReceipt = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const b = req.body || {};
  const code = String(b.code || '').trim().toUpperCase().slice(0, 20);
  const digits = String(b.phone || '').replace(/\D/g, '').slice(-10);
  const path = String(b.receipt_path || '').slice(0, 120);
  if (!code || digits.length < 7 || !RECEIPT_RE.test(path)) return res.status(400).json({ error: 'Faltan datos del comprobante' });
  const { data: appt } = await supabaseAdmin.from('appointments').select('*').eq('confirmation_code', code).maybeSingle();
  if (!appt || String(appt.client_phone || '').replace(/\D/g, '').slice(-10) !== digits) return res.status(404).json({ error: 'No encontramos tu reserva' });
  if (appt.payment_status === 'aprobado') return res.status(200).json({ ok: true, verified: true, status: 'aprobado', tracking_token: appt.tracking_token });
  const { error } = await supabaseAdmin.from('appointments').update({ receipt_path: path, payment_status: 'por_revisar' }).eq('id', appt.id);
  if (error) {
    console.error('[attach-receipt]', error.message);
    return res.status(500).json({ error: 'No pudimos guardar el comprobante' });
  }

  // Verificación automática: se lee el comprobante y se compara con la reserva
  let check = { ok: false, motivos: ['Sin verificar'] }, read = null;
  try {
    const { data: blob } = await supabaseAdmin.storage.from('comprobantes').download(path);
    if (blob) {
      read = await readReceipt(Buffer.from(await blob.arrayBuffer()), path.split('.').pop());
      check = checkReceipt(read, { deposit: appt.deposit_amount, pagos: await getPagos(), today: BOGOTA_TODAY() });
      // El mismo comprobante no puede servir para dos reservas
      if (check.ok && read?.referencia) {
        const { data: dup } = await supabaseAdmin.from('appointments').select('id')
          .eq('attribution->receipt->>referencia', read.referencia).neq('id', appt.id).limit(1);
        if (dup?.length) check = { ok: false, motivos: ['Ese comprobante ya se usó en otra reserva'] };
      }
    }
  } catch (e) { console.error('[receipt check]', e.message); }
  const attribution = { ...(appt.attribution || {}), receipt: read ? { ...read, ok: check.ok, motivos: check.motivos, checked_at: new Date().toISOString() } : { ok: false, motivos: check.motivos } };

  if (check.ok) {
    const row = await decidePayment(appt.id, true, { attribution }).catch((e) => { console.error('[auto approve]', e.message); if (e.full) check = { ok: false, motivos: [e.message] }; return null; });
    if (row) {
      await notifyTelegram(`✅ Pago verificado solo · ${appt.client_name || ''} · ${appt.service || ''}\n${moneyLine(read.monto, appt.service_value)}`);
      return res.status(200).json({ ok: true, verified: true, status: 'aprobado', tracking_token: row.tracking_token, wa_sent: row.wa_sent });
    }
  }
  await supabaseAdmin.from('appointments').update({ attribution }).eq('id', appt.id);
  const wa = await sendReservaGratis(appt.client_phone, 'reserva_web_recibida', [
    String(appt.client_name || '').split(/\s+/)[0] || 'cliente', appt.service, whenText(appt), appt.confirmation_code,
  ]).catch(() => ({ sent: false }));
  await notifyTelegram(`🧾 Comprobante por revisar · ${appt.client_name || ''} · ${appt.service || ''}\n${read?.monto ? moneyLine(read.monto, appt.service_value) : `Anticipo esperado: ${cop(appt.deposit_amount)} (no se pudo leer el monto)`}\nMotivo: ${check.motivos.join('; ')}\nRevísalo en ${SITE_URL}/admin#pagos`);
  return res.status(200).json({ ok: true, verified: false, status: 'por_revisar', wa_sent: Boolean(wa?.sent) });
};

async function notifyTelegram(text) {
  if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) return;
  try {
    await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text }),
    });
  } catch (_) {}
}

// ─── WhatsApp gratis: solo se escribe si el cliente nos habló en las últimas 24 h ───
// Meta acepta un mensaje fuera de esa ventana pero no lo entrega (falla después, sin aviso inmediato).
// Por eso se revisa aquí: si no hay ventana, se devuelve "no enviado" y el panel abre WhatsApp a mano.
const lastClientMessageAt = async (phone) => {
  const p = String(phone || '').replace(/\D/g, '').slice(-10);
  if (p.length < 10) return 0;
  const { data } = await supabaseAdmin.from('conversations').select('history').in('phone', [`57${p}`, p, `+57${p}`]);
  let t = 0;
  for (const row of data || []) for (const m of row.history || []) if (m.role === 'user' && m.timestamp) t = Math.max(t, Date.parse(m.timestamp) || 0);
  return t;
};
const sendReservaGratis = async (phone, name, params) => {
  if (process.env.WA_PAID_TEMPLATES !== '1') {
    const t = await lastClientMessageAt(phone).catch(() => 0);
    if (!t || Date.now() - t > 23.5 * 3600e3) return { sent: false, via: null };
  }
  return sendReservaMsg(phone, name, params);
};

// ─── Pantalla "Hoy" (admin) ────────────────────────────────────────
const HOY_FIELDS = 'id, client_name, client_phone, service, vehicle_type, placa, date, time, created_date, status, stage, bay, delivery_at, duration_hours, traslado, address, payment_status, deposit_amount, service_value, sale_value, paid_at, receipt_path, tracking_token, channel, price_display, attribution, origin, confirmation_code, notes, client_email';
const isCancelled = (a) => /cancel/i.test(a.status || '');
// Enlaces de los comprobantes: todos en una sola consulta, y se reutilizan 40 min (duran 1 hora)
const receiptUrls = new Map();
const signReceipts = async (paths) => {
  const now = Date.now();
  for (const [p, v] of receiptUrls) if (v.until < now) receiptUrls.delete(p);
  const missing = [...new Set(paths)].filter((p) => !receiptUrls.has(p));
  if (!missing.length) return;
  const { data } = await supabaseAdmin.storage.from('comprobantes').createSignedUrls(missing, 3600);
  for (const x of data || []) if (x.signedUrl && !x.error) receiptUrls.set(x.path, { url: x.signedUrl, until: now + 40 * 60000 });
};
const handleHoy = async (req, res) => {
  // El panel ve un año de historial (incluye canceladas, para poder restaurarlas)
  const panel = req.query.action === 'panel';
  const since = new Date(Date.now() - (panel ? 400 : 240) * 86400000).toISOString();
  const now = nowBogota();
  // Todo se pide al tiempo: la espera es la de la consulta más lenta, no la suma de todas
  const [first, cfg, cards, pagos, blocks, views] = await Promise.all([
    supabaseAdmin.from('appointments').select(HOY_FIELDS).gte('created_date', since),
    getAgenda(),
    allCards().catch((e) => { console.error('[loyalty]', e.message); return null; }),
    getPagos(), getBlocks(),
    panel ? loadVisits(now.date) : null,
  ]);
  let { data, error } = first;
  if (error) {
    // Sin el SQL nuevo: traer todo y seguir
    ({ data, error } = await supabaseAdmin.from('appointments').select('*').gte('created_date', since));
  }
  if (error) return res.status(500).json({ error: error.message });
  if (!panel) data = (data || []).filter((a) => !isCancelled(a));
  const from = addDays(now.date, panel ? -366 : -21), to = addDays(now.date, panel ? 365 : 14);
  const list = [];
  for (const a of data || []) {
    const iso = toISODate(a.date, a.created_date);
    const pending = a.payment_status === 'por_revisar';
    if (!pending && (!iso || iso < from || iso > to)) continue;
    const hour = hourOf(a.time) ?? hourOf(String(a.date || '').split(/a las/i)[1]);
    const delivery = a.delivery_at
      ? { date: a.delivery_at.slice(0, 10), time: a.delivery_at.slice(11, 16) }
      : iso ? estimateDelivery(cfg, iso, `${hour ?? 8}:00`, Number(a.duration_hours) || serviceHours(a.service, SERVICES)) : null;
    list.push({ ...a, iso, hour, delivery, receipt_url: null, cancelled: isCancelled(a) });
  }
  const withReceipt = list.filter((a) => a.receipt_path && (panel || a.payment_status === 'por_revisar'));
  await signReceipts(withReceipt.map((a) => a.receipt_path)).catch((e) => console.error('[comprobantes]', e.message));
  for (const a of withReceipt) a.receipt_url = receiptUrls.get(a.receipt_path)?.url || null;
  if (cards) for (const a of list) a.loyalty = cards.get(phoneKey(a.client_phone)) || null;
  res.setHeader('Cache-Control', 'no-store');
  const base = { today: now.date, now: now.hour, cfg, pagos, blocks, appts: list };
  if (req.query.action !== 'panel') return res.status(200).json(base);
  return res.status(200).json({ ...base, stats: buildStats((data || []).filter((a) => !isCancelled(a)), now.date, views) });
};

// ─── Métricas del panel: embudo, ventas por origen, serie diaria y actividad ──
const channelName = (a) => {
  const c = String(a.attribution?.channel || a.channel || a.origin || '').toLowerCase();
  if (/meta|facebook|fb|instagram_ads|paid_social/.test(c)) return 'Anuncios Meta';
  if (/google|gclid|cpc/.test(c)) return 'Google';
  if (/instagram|ig/.test(c)) return 'Instagram';
  if (/whatsapp|bot/.test(c)) return 'WhatsApp';
  if (/web|organic|direct|directo|referral/.test(c)) return 'Página web';
  if (/manual|agenda|panel/.test(c)) return 'En el taller';
  return 'Otro';
};
const dayOf = (ts) => new Date(new Date(ts).getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);
// Visitas por día. Se recuerdan 2 minutos: el panel se refresca cada 40 segundos y son miles de filas.
let visitsMemo = null;
const loadVisits = async (today) => {
  if (visitsMemo?.today === today && visitsMemo.until > Date.now()) return visitsMemo.by;
  const { data, error } = await supabaseAdmin.from('page_views').select('session_id, created_at')
    .gte('created_at', addDays(today, -29) + 'T05:00:00Z').limit(20000);
  const by = {};
  for (const v of data || []) { const d = dayOf(v.created_at); (by[d] ||= new Set()).add(v.session_id || v.created_at); }
  if (!error) visitsMemo = { today, by, until: Date.now() + 120000 };
  return by;
};
const buildStats = (rows, today, visitsBy) => {
  const since30 = addDays(today, -29), since14 = addDays(today, -13);
  const inRange = (ts, from) => ts && dayOf(ts) >= from;
  const valueOf = (a) => Number(a.sale_value) || Number(a.service_value) || parseInt(String(a.price_display || '').replace(/\D/g, ''), 10) || 0;
  const web = rows.filter((a) => a.channel === 'web');
  const range = (from) => {
    const visits = Object.entries(visitsBy).filter(([d]) => d >= from).reduce((n, [, set]) => n + set.size, 0);
    const reservas = web.filter((a) => inRange(a.created_date, from));
    const comprobantes = reservas.filter((a) => a.receipt_path);
    const aprobadas = reservas.filter((a) => a.payment_status === 'aprobado');
    const vendidas = rows.filter((a) => inRange(a.paid_at, from) && a.sale_value);
    const ingresos = vendidas.reduce((n, a) => n + Number(a.sale_value), 0);
    const anticipos = aprobadas.reduce((n, a) => n + (Number(a.deposit_amount) || 0), 0);
    const porOrigen = {};
    for (const a of rows.filter((x) => inRange(x.created_date, from))) {
      const k = channelName(a); porOrigen[k] ||= { citas: 0, ventas: 0, ingresos: 0 }; porOrigen[k].citas++;
    }
    for (const a of vendidas) { const k = channelName(a); porOrigen[k] ||= { citas: 0, ventas: 0, ingresos: 0 }; porOrigen[k].ventas++; porOrigen[k].ingresos += Number(a.sale_value); }
    const citasTodas = rows.filter((a) => inRange(a.created_date, from));
    return {
      visits, reservas: reservas.length, comprobantes: comprobantes.length, aprobadas: aprobadas.length,
      citas: citasTodas.length, ventas: vendidas.length, ingresos, anticipos,
      ticket: vendidas.length ? Math.round(ingresos / vendidas.length) : 0,
      valorReservado: reservas.reduce((n, a) => n + valueOf(a), 0),
      conversion: visits ? Math.round((reservas.length / visits) * 1000) / 10 : 0,
      ids: { citas: citasTodas.map((a) => a.id), reservas: reservas.map((a) => a.id), comprobantes: comprobantes.map((a) => a.id), aprobadas: aprobadas.map((a) => a.id), ventas: vendidas.map((a) => a.id) },
      origen: Object.entries(porOrigen).map(([k, v]) => ({ canal: k, ...v })).sort((a, b) => b.ingresos - a.ingresos || b.citas - a.citas),
    };
  };
  const series = [];
  for (let d = since14; d <= today; d = addDays(d, 1)) {
    series.push({
      date: d,
      visitas: visitsBy[d]?.size || 0,
      citas: rows.filter((a) => a.created_date && dayOf(a.created_date) === d).length,
      ingresos: rows.filter((a) => a.paid_at && dayOf(a.paid_at) === d).reduce((n, a) => n + (Number(a.sale_value) || 0), 0),
    });
  }
  const feed = [];
  for (const a of rows) {
    const who = String(a.client_name || 'Cliente').split(/\s+/)[0];
    if (a.created_date) feed.push({ at: a.created_date, kind: a.channel === 'web' ? 'reserva_web' : 'cita', text: `${who} reservó ${a.service || ''}`, canal: channelName(a), value: valueOf(a) });
    if (a.paid_at && a.sale_value) feed.push({ at: a.paid_at, kind: 'venta', text: `Venta a ${who}`, canal: channelName(a), value: Number(a.sale_value) });
  }
  feed.sort((x, y) => String(y.at).localeCompare(String(x.at)));
  return { d7: range(addDays(today, -6)), d30: range(since30), hoy: range(today), series, feed: feed.slice(0, 15) };
};

const handlePaymentDecision = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { id, approve } = req.body || {};
  if (!id) return res.status(400).json({ error: 'Falta la cita' });
  // Cuánto llegó de verdad (el cliente puede pagar más del anticipo, incluso todo)
  const amount = Math.max(0, Math.min(50000000, parseInt(String(req.body?.amount ?? '').replace(/\D/g, ''), 10) || 0));
  try { return res.status(200).json(await decidePayment(id, approve, {}, amount || null, !!req.body?.force)); }
  catch (e) { if (e.full) return res.status(409).json({ full: true, error: e.message }); return res.status(500).json({ error: e.message }); }
};

// Aprobar o rechazar un pago: WhatsApp al cliente y, al aprobar, la venta a Meta.
// La usan el botón del panel y la verificación automática del comprobante.
async function decidePayment(id, approve, extra = {}, amount = null, force = false) {
  const upd = approve
    ? { payment_status: 'aprobado', ...extra }
    : { payment_status: 'rechazado', status: 'cancelada', ...extra };
  if (approve) {
    // Enlace "Mi carro" listo para mandarlo en el mensaje de confirmación
    const { data: cur } = await supabaseAdmin.from('appointments').select('tracking_token, attribution, deposit_amount, id, date, time, service, duration_hours, status, created_date').eq('id', id).maybeSingle();
    // La reserva estaba cancelada (pago rechazado antes): vuelve a quedar confirmada, si su hora sigue libre
    if (/cancel/i.test(cur?.status || '')) {
      const full = !force && await panelSlotFull(cur, cur.id);
      if (full) throw Object.assign(new Error('El pago está bien, pero esa hora ya se ocupó con otra cita.'), { full: true });
      upd.status = 'confirmada';
    }
    if (!cur?.tracking_token) upd.tracking_token = Array.from(crypto.getRandomValues(new Uint8Array(18)), (x) => REF_CHARS[x % REF_CHARS.length]).join('');
    // Lo que pagó: lo que confirma el equipo, o lo que se leyó del comprobante, o el anticipo
    const attr = upd.attribution || cur?.attribution || {};
    const paid = amount || Number(attr.receipt?.monto) || Number(cur?.deposit_amount) || null;
    if (paid) upd.attribution = { ...attr, paid_amount: paid };
  }
  const { data, error } = await supabaseAdmin.from('appointments').update(upd).eq('id', id).select().single();
  if (error) throw new Error(error.message);
  const first = String(data.client_name || '').split(/\s+/)[0] || 'cliente';
  const pickup = /recog|entreg/i.test(data.traslado || '') && !/traigo y recojo/i.test(data.traslado || '');
  // Seguridad en la recogida: quién va por el vehículo y qué debe revisar el cliente
  const note = pickup ? pickupNote(await getPickupTeam(supabaseAdmin).catch(() => [])) : '';
  const wa = approve
    ? await sendReservaGratis(data.client_phone, 'reserva_web_confirmada', [
        first, data.service, whenText(data),
        pickup && data.address ? `Recogemos en ${data.address}.${note ? ' ' + note : ''}` : 'Te esperamos en Carrera 27 #48-26',
        data.tracking_token ? `${SITE_URL}/mi-carro/${data.tracking_token}` : SITE_URL,
      ])
    : await sendReservaGratis(data.client_phone, 'reserva_web_pago_rechazado', [first, data.confirmation_code || '']);

  // El botón de aprobar es el que le cuenta la venta a Meta: valor completo del servicio.
  let meta = { sent: false };
  if (approve) {
    const value = Number(data.service_value) || parseInt(String(data.price_display || '').replace(/\D/g, ''), 10) || 0;
    let lead = null;
    if (data.attribution?.ref) ({ data: lead } = await supabaseAdmin.from('web_leads').select('*').eq('ref', data.attribution.ref).maybeSingle());
    // Una sola venta por cita: si ya se le contó a Meta, no se repite (Meta solo deduplica 48 h).
    const prev = data.attribution?.meta?.purchase_sent_at;
    if (!prev) meta = await sendPurchase(data, value, lead);
    const now = new Date().toISOString();
    const upd2 = {};
    if (value && !data.paid_at) Object.assign(upd2, { sale_value: value, paid_at: now });
    if (meta.sent) upd2.attribution = { ...(data.attribution || {}), meta: { ...(data.attribution?.meta || {}), purchase_sent_at: now, purchase_source: meta.source } };
    if (Object.keys(upd2).length) await supabaseAdmin.from('appointments').update(upd2).eq('id', id);
  }
  return { ...data, wa_sent: Boolean(wa?.sent), meta_sent: Boolean(meta.sent), pickup_note: note };
}

// Clientes: se arman con todas las citas (por celular) + la tabla clients.
const last10 = (p) => String(p || '').replace(/\D/g, '').slice(-10);
// Al borrar citas se borran también sus comprobantes guardados (no quedan archivos sueltos)
const removeReceipts = async (paths) => {
  const list = (paths || []).filter(Boolean);
  if (list.length) await supabaseAdmin.storage.from('comprobantes').remove(list).catch(() => {});
};

const handleClients = async (req, res) => {
  if (req.method === 'DELETE') {
    // Borra a la persona: su ficha y todas sus citas. No se puede deshacer.
    const p10 = last10(req.body?.phone);
    if (p10.length < 7) return res.status(400).json({ error: 'Celular no válido' });
    const { data: appts } = await supabaseAdmin.from('appointments').select('id, client_phone, receipt_path').like('client_phone', `%${p10.slice(-7)}%`);
    const mine = (appts || []).filter((a) => last10(a.client_phone) === p10);
    const ids = mine.map((a) => a.id);
    if (ids.length) {
      const { error } = await supabaseAdmin.from('appointments').delete().in('id', ids);
      if (error) return res.status(500).json({ error: error.message });
      await removeReceipts(mine.map((a) => a.receipt_path));
    }
    const { data: cl } = await supabaseAdmin.from('clients').select('phone');
    const phones = (cl || []).map((c) => c.phone).filter((ph) => last10(ph) === p10);
    if (phones.length) await supabaseAdmin.from('clients').delete().in('phone', phones);
    return res.status(200).json({ ok: true, deleted_appointments: ids.length });
  }
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const [{ data: appts }, { data: cl }] = await Promise.all([
    supabaseAdmin.from('appointments').select('id, client_name, client_phone, service, date, created_date, status, sale_value, service_value, channel, origin, placa, vehicle_type').order('created_date', { ascending: true }),
    supabaseAdmin.from('clients').select('*'),
  ]);
  const map = new Map();
  const get = (phone, name) => {
    const k = last10(phone);
    if (k.length < 7) return null;
    if (!map.has(k)) map.set(k, { phone: k, name: name || '', visits: 0, spent: 0, last: null, first: null, placas: [], channel: null, cancelled: 0 });
    return map.get(k);
  };
  for (const a of appts || []) {
    const c = get(a.client_phone, a.client_name);
    if (!c) continue;
    if (a.client_name) c.name = a.client_name;
    const iso = toISODate(a.date, a.created_date);
    if (isCancelled(a)) { c.cancelled++; continue; }
    c.visits++;
    c.spent += Number(a.sale_value) || 0;
    if (iso && (!c.last || iso > c.last)) c.last = iso;
    if (iso && (!c.first || iso < c.first)) c.first = iso;
    if (a.placa && !c.placas.includes(a.placa)) c.placas.push(a.placa);
    if (!c.channel) c.channel = a.channel || a.origin || null;
  }
  for (const r of cl || []) {
    const c = get(r.phone, r.name);
    if (c && !c.name) c.name = r.name || '';
  }
  const cards = await allCards().catch(() => null);
  if (cards) for (const c of map.values()) c.loyalty = cards.get(c.phone) || null;
  const list = [...map.values()].sort((a, b) => String(b.last || '').localeCompare(String(a.last || '')));
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ clients: list });
};

// Equipo: correos que pueden entrar a "Hoy" y al panel.
const handleTeam = async (req, res, admin) => {
  // Con la tabla admin_emails (SQL de seguridad) se usa esa; si no existe, la lista en bot_config.
  const probe = await supabaseAdmin.from('admin_emails').select('email').limit(1);
  const useTable = !probe.error;
  const saveList = (list) => supabaseAdmin.from('bot_config').upsert({ key: ADMINS_KEY, value: JSON.stringify([...new Set(list)]) }, { onConflict: 'key' });

  if (req.method === 'GET') {
    if (useTable) {
      const { data } = await supabaseAdmin.from('admin_emails').select('email, created_at').order('created_at');
      return res.status(200).json({ members: data || [], me: admin.email });
    }
    const listed = await getConfigAdmins(supabaseAdmin);
    const { data: users } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const legacy = (users?.users || []).filter((u) => u.created_at < '2026-12-17T00:00:00Z').map((u) => (u.email || '').toLowerCase());
    const members = [...new Set([...legacy, ...listed])].filter(Boolean).map((email) => ({ email }));
    return res.status(200).json({ members, me: admin.email });
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Correo no válido' });
  if (req.method === 'POST') {
    const password = String(req.body?.password || '');
    if (password.length < 8) return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres' });
    const { error: cErr } = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
    if (cErr && !/already|registered|exists/i.test(cErr.message || '')) return res.status(400).json({ error: cErr.message });
    const { error } = useTable
      ? await supabaseAdmin.from('admin_emails').upsert({ email }, { onConflict: 'email' })
      : await saveList([...(await getConfigAdmins(supabaseAdmin)), email]);
    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json({ ok: true, existed: Boolean(cErr) });
  }
  if (req.method === 'DELETE') {
    if (email === admin.email) return res.status(400).json({ error: 'No te puedes quitar a ti mismo' });
    const { error } = useTable
      ? await supabaseAdmin.from('admin_emails').delete().eq('email', email)
      : await saveList((await getConfigAdmins(supabaseAdmin)).filter((e) => e !== email));
    if (!useTable) {
      // Las cuentas antiguas entran por antigüedad: para sacarlas hay que bloquear la cuenta.
      const { data: users } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const u = (users?.users || []).find((x) => (x.email || '').toLowerCase() === email);
      if (u) await supabaseAdmin.auth.admin.updateUserById(u.id, { ban_duration: '876000h' });
    }
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ error: 'Method not allowed' });
};

export default async function handler(req, res) {
  try { return await route(req, res); }
  catch (e) {
    console.error('[appointments]', e?.message);
    return res.status(503).json({ error: 'No pudimos conectar con la agenda. Intenta de nuevo.' });
  }
}

async function route(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  // Reserva pública desde la página (no requiere sesión)
  if (req.query.action === 'book') return handlePublicBooking(req, res);
  if (req.query.action === 'availability') return handleAvailability(req, res);
  if (req.query.action === 'track') return handleTrack(req, res);
  if (req.query.action === 'payment-info' && req.method === 'GET') return handlePaymentInfo(req, res);
  if (req.query.action === 'receipt-url') return handleReceiptUrl(req, res);
  if (req.query.action === 'attach-receipt') return handleAttachReceipt(req, res);

  const admin = await requireAdmin(req, res, supabaseAdmin);
  if (!admin) return;

  // Delegar a sub-handlers cuando action lo requiere
  if (req.query.action === 'blocks') return handleBlocks(req, res);
  if (req.query.action === 'loyalty-redeem') return handleLoyaltyRedeem(req, res);
  if (req.query.action === 'agenda-config') return handleAgendaConfig(req, res);
  if (req.query.action === 'payment-info') return savePaymentInfo(req, res);
  if (req.query.action === 'hoy' || req.query.action === 'panel') return handleHoy(req, res);
  if (req.query.action === 'payment-decision') return handlePaymentDecision(req, res);
  if (req.query.action === 'team') return handleTeam(req, res, admin);
  if (req.query.action === 'pickup') {
    try {
      if (req.method === 'PUT') {
        const team = await savePickupTeam(supabaseAdmin, Array.isArray(req.body?.team) ? req.body.team.slice(0, 20) : []);
        return res.status(200).json({ team, note: pickupNote(team) });
      }
      const team = await getPickupTeam(supabaseAdmin);
      return res.status(200).json({ team, note: pickupNote(team) });
    } catch (e) { return res.status(500).json({ error: e.message }); }
  }
  if (req.query.action === 'clients') return handleClients(req, res);
  if (req.query.action === 'wa-setup') {
    const WABA_KEY = 'whatsapp_waba_id';
    if (req.method === 'PUT') {
      // Guardar el ID de la cuenta de WhatsApp Business pegado en Ajustes (se prueba antes con Meta)
      const id = String(req.body?.waba_id || '').replace(/\D/g, '');
      if (id.length < 8 || id.length > 25) return res.status(400).json({ error: 'Ese ID no parece válido: son solo números (unos 15 dígitos).' });
      const chk = await checkWaba(id);
      if (!chk.ok) return res.status(400).json({ error: `Meta no aceptó ese ID: ${chk.error}` });
      const { error } = await supabaseAdmin.from('bot_config').upsert({ key: WABA_KEY, value: id }, { onConflict: 'key' });
      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json(await ensureTemplates(id));
    }
    const { data: row } = await supabaseAdmin.from('bot_config').select('value').eq('key', WABA_KEY).maybeSingle();
    const stored = row?.value ? String(row.value).replace(/\D/g, '') : null;
    const out = req.method === 'POST' ? await ensureTemplates(stored) : await templateStatus(stored);
    // Si la app encontró la cuenta sola, se guarda para no buscarla otra vez
    if (!stored && out.waba && !process.env.WHATSAPP_WABA_ID) {
      await supabaseAdmin.from('bot_config').upsert({ key: WABA_KEY, value: String(out.waba) }, { onConflict: 'key' });
    }
    return res.status(200).json(out);
  }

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
    const ALLOWED = ['status', 'date', 'time', 'service', 'services', 'notes', 'traslado', 'pickup_option', 'pickup_price', 'total_amount', 'discount', 'client_name', 'client_phone', 'client_email', 'client_birthday', 'vehicle_type', 'vehicle_plate', 'duration_hours', 'origin', 'reminder_sent', 'price_display', 'delivery_at', 'stage', 'bay', 'tracking_token', 'placa', 'payment_status', 'address', 'service_value', 'sale_value'];
    const safe = Object.fromEntries(Object.entries(updates).filter(([k]) => ALLOWED.includes(k)));
    if (Object.keys(safe).length === 0) return res.status(400).json({ error: 'No valid fields' });
    // Mover o cambiar el servicio de una cita: que no se cruce con otras (salvo que el admin confirme)
    if (!req.body.force && ('date' in safe || 'time' in safe || 'service' in safe || 'duration_hours' in safe || 'status' in safe)) {
      let q = supabaseAdmin.from('appointments').select('id, date, time, service, duration_hours, status, stage, created_date');
      q = id ? q.eq('id', id) : q.eq('confirmation_code', confirmation_code);
      const { data: cur } = await q.maybeSingle();
      const next = cur && { ...cur, ...safe };
      // Un cambio de estado solo se revisa al restaurar una cancelada: su hora pudo ocuparse
      const moves = 'date' in safe || 'time' in safe || 'service' in safe || 'duration_hours' in safe || /cancel/i.test(cur?.status || '');
      if (next && moves && !/cancel/i.test(next.status || '') && next.stage !== 'entregado') {
        const full = await panelSlotFull(next, cur.id);
        if (full) return res.status(409).json({ full: true, error: full });
      }
    }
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
    const ALLOWED_INSERT = ['service','vehicle_type','date','time','price_display','confirmation_code','client_name','client_phone','client_email','client_birthday','traslado','cedula','placa','status','channel','created_date','origin','lead_type','reminder_sent','pickup_option','pickup_price','total_amount','discount','duration_hours','services','notes','delivery_at','stage','bay','tracking_token','attribution','service_value','address'];
    const row = Object.fromEntries(Object.entries(body).filter(([k, v]) => ALLOWED_INSERT.includes(k) && v != null));
    if (row.client_birthday && String(row.client_birthday).trim().length < 3) delete row.client_birthday;
    if (!body.force && !/cancel/i.test(row.status || '')) {
      const full = await panelSlotFull(row, null);
      if (full) return res.status(409).json({ full: true, error: full });
    }
    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('appointments')
      .insert(row)
      .select()
      .single();
    if (insertErr) {
      console.error('APPT INSERT ERROR:', JSON.stringify(insertErr), 'ROW:', JSON.stringify(row));
      return res.status(500).json({ error: insertErr.message });
    }

    // La página pudo tomar ese último puesto en el mismo segundo
    if (!body.force && !/cancel/i.test(row.status || '') && toISODate(inserted.date, inserted.created_date) && inserted.time) {
      try {
        if (await overbookedAfterInsert(supabaseAdmin, inserted)) {
          await supabaseAdmin.from('appointments').delete().eq('id', inserted.id);
          return res.status(409).json({ full: true, error: 'Ese horario se acaba de ocupar.' });
        }
      } catch (e) { console.error('[panel] verificación de cupo', e?.message); }
    }

    // Notificar Telegram — await para que Vercel no corte la función antes de que el fetch complete
    try {
      const drivers = activeDrivers(await getPickupTeam(supabaseAdmin));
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
      const { data: gone, error } = await supabaseAdmin
        .from('appointments')
        .delete()
        .eq(field, value)
        .select('id, receipt_path');
      if (error) throw error;
      if (!gone?.length) return res.status(404).json({ error: 'Esa cita ya no existe' });
      await removeReceipts(gone.map((a) => a.receipt_path));
      return res.status(200).json({ ok: true, deleted: gone.length });
    } catch (e) {
      console.error('[DELETE appointment]', e);
      return res.status(500).json({ error: e.message || 'Delete failed' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
