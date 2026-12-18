// api/capi.js — Meta Conversions API
//
// POST /api/capi?type=web      (público)  Eventos del sitio: Contact, AddToCart, InitiateCheckout, Schedule…
//                                         Mismo event_id que el Pixel → Meta deduplica.
//                                         Guarda la visita en web_leads (ref → origen, fbc, fbp).
// POST /api/capi               (admin)    { appointment, kind: 'purchase' | 'schedule', value }
//                                         'purchase' = venta cobrada en el taller (action_source physical_store).
//
// Referencias (docs oficiales de Meta):
//  - parameters/server-event · customer-information-parameters · fbp-and-fbc · deduplicate-pixel-and-server-events

import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from './_lib/adminAuth.js';
import { contentIdsOf, sendWhatsAppEvent } from './_lib/meta.js';

const META_PIXEL_ID   = process.env.META_PIXEL_ID;
const META_CAPI_TOKEN = process.env.META_CAPI_TOKEN;
const META_TEST_CODE  = process.env.META_TEST_EVENT_CODE; // opcional: ver eventos en "Probar eventos"
const GRAPH_VERSION   = process.env.META_GRAPH_VERSION || 'v27.0';

const supabaseAdmin = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  : null;

const WEB_EVENTS = new Set(['Contact', 'AddToCart', 'InitiateCheckout', 'Schedule', 'Lead', 'ViewContent', 'FindLocation']);
const LEAD_EVENTS = new Set(['Contact', 'InitiateCheckout', 'Schedule', 'Lead']);
const ALLOWED_ORIGINS = /^https:\/\/(www\.)?esteticarmanizales\.com$|^https:\/\/esteticar-vff[a-z0-9-]*\.vercel\.app$|^http:\/\/localhost(:\d+)?$/;

const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
const hashed = (v) => (v ? [sha256(String(v))] : undefined);

// Normalización según Meta: teléfono solo dígitos con indicativo de país; nombres en minúscula.
export const normPhone = (raw) => {
  let d = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  if (d.length === 10 && d.startsWith('3')) d = '57' + d; // celular colombiano sin indicativo
  return d.length >= 11 ? d : '';
};
const normName = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\s]/gu, '').trim();
const last10 = (raw) => String(raw || '').replace(/\D/g, '').slice(-10);

const parsePrice = (display) => {
  const n = parseInt(String(display || '').replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(n) ? n : 0;
};

const clientIp = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || undefined;

/** Debe coincidir con channelOf() en src/lib/track.js */
export function channelOf(a = {}) {
  const src = String(a.utm_source || '').toLowerCase();
  const med = String(a.utm_medium || '').toLowerCase();
  const refr = String(a.referrer || '').toLowerCase();
  const paid = /paid|cpc|ppc|ads?$/.test(med);
  if (a.gclid) return 'Anuncios Google';
  if (/^(fb|facebook|ig|instagram|meta)$/.test(src)) return paid || a.fbclid ? 'Anuncios Meta' : 'Meta orgánico';
  if (src === 'google') return paid ? 'Anuncios Google' : 'Google';
  if (src) return src;
  if (a.fbclid) return 'Anuncios Meta';
  if (refr.includes('google.')) return 'Google orgánico';
  if (refr.includes('instagram.')) return 'Instagram orgánico';
  if (refr.includes('facebook.')) return 'Facebook orgánico';
  if (refr) return 'Otro sitio';
  return 'Directo';
}

// Solo se guardan campos conocidos y cortos del origen.
const cleanAttribution = (a) => {
  if (!a || typeof a !== 'object') return null;
  const keys = ['ref', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid', 'referrer', 'landing', 'first_seen', 'last_touch'];
  const out = {};
  keys.forEach((k) => { if (a[k] != null && a[k] !== '') out[k] = typeof a[k] === 'string' ? a[k].slice(0, 300) : a[k]; });
  out.channel = channelOf(out);
  return out;
};

async function sendToMeta(events) {
  const payload = { data: events };
  if (META_TEST_CODE) payload.test_event_code = META_TEST_CODE;
  const resp = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${META_PIXEL_ID}/events?access_token=${META_CAPI_TOKEN}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  const json = await resp.json();
  if (json.error) throw new Error(json.error.message);
  return json;
}

// ─── Eventos del sitio (públicos) ──────────────────────────────────
async function handleWeb(req, res) {
  const origin = req.headers.origin || '';
  if (origin && !ALLOWED_ORIGINS.test(origin)) return res.status(403).json({ error: 'Origen no permitido' });

  const b = req.body || {};
  if (!WEB_EVENTS.has(b.event_name) || typeof b.event_id !== 'string' || b.event_id.length > 80) {
    return res.status(400).json({ error: 'Evento inválido' });
  }

  const ip = clientIp(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 400);
  const attribution = cleanAttribution(b.attribution);
  const ref = typeof b.ref === 'string' && /^[A-Z0-9]{4,8}$/.test(b.ref) ? b.ref : null;
  const fbc = typeof b.fbc === 'string' && b.fbc.startsWith('fb.') ? b.fbc.slice(0, 300) : undefined;
  const fbp = typeof b.fbp === 'string' && b.fbp.startsWith('fb.') ? b.fbp.slice(0, 100) : undefined;
  const phone = normPhone(b.user?.phone);
  const [first, ...rest] = normName(b.user?.name).split(/\s+/).filter(Boolean);

  // 1) Guardar la visita (sirve para atribuir la venta aunque cierre por WhatsApp)
  if (supabaseAdmin && ref && LEAD_EVENTS.has(b.event_name)) {
    const row = { ref, attribution, fbc: fbc || null, fbp: fbp || null, client_ip: ip || null, user_agent: ua || null, last_seen: new Date().toISOString(), last_event: b.event_name };
    if (phone) { row.phone = phone; row.matched_at = new Date().toISOString(); }
    const { error } = await supabaseAdmin.from('web_leads').upsert(row, { onConflict: 'ref' });
    if (error) console.error('[web_leads upsert]', error.message);
  }

  // 2) Enviar a Meta
  if (!META_PIXEL_ID || !META_CAPI_TOKEN) return res.status(200).json({ ok: true, meta: 'no configurado' });

  const cd = b.custom_data || {};
  const custom_data = { currency: 'COP' };
  if (Number.isFinite(Number(cd.value)) && Number(cd.value) > 0) custom_data.value = Math.round(Number(cd.value));
  if (typeof cd.content_name === 'string') custom_data.content_name = cd.content_name.slice(0, 200);
  if (Number.isInteger(cd.num_items)) custom_data.num_items = cd.num_items;
  // Identificadores del servicio: así Meta sabe qué servicio vende cada anuncio
  const ids = Array.isArray(cd.content_ids) ? cd.content_ids.filter((x) => typeof x === 'string' && /^[a-z0-9-]{2,60}$/.test(x)).slice(0, 10) : [];
  if (ids.length) {
    custom_data.content_ids = ids;
    custom_data.content_type = 'product';
    custom_data.contents = ids.map((id) => ({ id, quantity: 1 }));
  }

  const user_data = {
    client_ip_address: ip,       // sin cifrar (lo exige Meta)
    client_user_agent: ua,       // sin cifrar
    fbc, fbp,                    // sin cifrar
    external_id: ref ? hashed(ref) : undefined,
    ph: phone ? hashed(phone) : undefined,
    fn: first ? hashed(first) : undefined,
    ln: rest.length ? hashed(rest.join(' ')) : undefined,
    country: hashed('co'),
  };

  try {
    const r = await sendToMeta([{
      event_name: b.event_name,
      event_time: Math.floor(Date.now() / 1000),
      event_id: b.event_id,
      action_source: 'website',
      event_source_url: String(b.event_source_url || '').slice(0, 500) || 'https://www.esteticarmanizales.com/',
      user_data,
      custom_data,
    }]);
    return res.status(200).json({ ok: true, events_received: r.events_received });
  } catch (e) {
    console.error('[CAPI web]', b.event_name, e.message);
    return res.status(200).json({ ok: false }); // nunca romper la página por esto
  }
}

// ─── Venta cobrada / cita agendada (admin) ─────────────────────────
async function findWebLead(appt) {
  if (!supabaseAdmin) return null;
  const ref = appt.attribution?.ref;
  if (ref) {
    const { data } = await supabaseAdmin.from('web_leads').select('*').eq('ref', ref).maybeSingle();
    if (data) return data;
  }
  const p10 = last10(appt.clientPhone || appt.client_phone);
  if (p10.length < 10) return null;
  const { data } = await supabaseAdmin.from('web_leads').select('*')
    .like('phone', `%${p10}`).order('last_seen', { ascending: false }).limit(1);
  return data?.[0] || null;
}

async function handleAdmin(req, res) {
  if (!supabaseAdmin) return res.status(500).json({ error: 'Falta SUPABASE_SERVICE_ROLE_KEY' });
  const admin = await requireAdmin(req, res, supabaseAdmin);
  if (!admin) return;

  const { appointment: appt, kind = 'purchase', value } = req.body || {};
  if (!appt) return res.status(400).json({ error: 'Falta appointment' });

  const amount = Math.round(Number(value)) || parsePrice(appt.priceDisplay || appt.price_display);
  if (!amount) return res.status(400).json({ error: 'Sin valor válido' });

  const lead = await findWebLead(appt);
  const attribution = appt.attribution || lead?.attribution || null;
  const phone = normPhone(appt.clientPhone || appt.client_phone) || normPhone(lead?.phone);
  const [first, ...rest] = normName(appt.clientName || appt.client_name).split(/\s+/).filter(Boolean);

  const user_data = {
    ph: phone ? hashed(phone) : undefined,
    fn: first ? hashed(first) : undefined,
    ln: rest.length ? hashed(rest.join(' ')) : undefined,
    ct: hashed('manizales'),
    country: hashed('co'),
    external_id: attribution?.ref ? hashed(attribution.ref) : undefined,
    fbc: lead?.fbc || undefined,
    fbp: lead?.fbp || undefined,
  };

  const isPurchase = kind === 'purchase';
  const event = {
    event_name: isPurchase ? 'Purchase' : 'Schedule',
    event_time: Math.floor(Date.now() / 1000),
    // ID estable por cita: si se registra dos veces, Meta conserva solo la primera.
    event_id: `${isPurchase ? 'purchase' : 'schedule'}-${appt.id || appt.confirmationCode}`,
    action_source: isPurchase ? 'physical_store' : 'system_generated',
    user_data,
    custom_data: { value: amount, currency: 'COP', content_name: appt.service, content_type: 'product', content_ids: contentIdsOf(appt.service), contents: contentIdsOf(appt.service).map((id) => ({ id, quantity: 1 })) },
  };

  // La cita tal como está guardada: dice si la venta ya se le contó a Meta (al aprobar el comprobante).
  let saved = null;
  if (supabaseAdmin && appt.id) {
    ({ data: saved } = await supabaseAdmin.from('appointments')
      .select('id, client_name, client_phone, service, traslado, confirmation_code, attribution, paid_at, sale_value, channel, payment_status').eq('id', appt.id).maybeSingle());
  }
  const savedAttr = saved?.attribution || null;
  // Reserva de la página: la venta se cuenta SOLO al aprobar el comprobante, con el valor completo
  // del servicio. Lo que se cobre después en el taller no se vuelve a contar.
  const webBooking = saved?.channel === 'web';
  const alreadySent = isPurchase && (webBooking || Boolean(savedAttr?.meta?.purchase_sent_at));

  // Guardar en la cita el valor cobrado y el origen (para el reporte de ventas por canal).
  // La fecha de la venta es la primera vez que se cobró: no se mueve al entregar.
  if (supabaseAdmin && isPurchase && appt.id && !(webBooking && saved?.payment_status === 'aprobado' && saved?.sale_value)) {
    const upd = { sale_value: amount };
    if (!saved?.paid_at) upd.paid_at = new Date().toISOString();
    if (!savedAttr && attribution) upd.attribution = attribution;
    const { error } = await supabaseAdmin.from('appointments').update(upd).eq('id', appt.id);
    if (error) console.error('[appointments sale]', error.message);
  }

  // Una sola venta por cita en Meta: si ya se envió, no se cuenta dos veces.
  if (alreadySent) return res.status(200).json({ ok: true, meta: webBooking ? 'reserva web: se cuenta al aprobar el comprobante' : 'ya enviada', channel: attribution?.channel || null });

  const markSent = async (source) => {
    if (!supabaseAdmin || !appt.id || !isPurchase) return;
    const base = savedAttr || attribution || {};
    await supabaseAdmin.from('appointments').update({ attribution: { ...base, meta: { ...(base.meta || {}), purchase_sent_at: new Date().toISOString(), purchase_source: source } } }).eq('id', appt.id);
  };

  // Vino de un anuncio de WhatsApp: la venta va por el canal de mensajes, ligada al clic del anuncio.
  if (isPurchase && savedAttr?.ctwa_clid) {
    const wa = await sendWhatsAppEvent('Purchase', { ...saved, attribution: savedAttr }, amount);
    if (wa.sent) { await markSent('business_messaging'); return res.status(200).json({ ok: true, events_received: wa.events_received, channel: 'Anuncios WhatsApp' }); }
  }

  if (!META_PIXEL_ID || !META_CAPI_TOKEN) {
    return res.status(200).json({ ok: true, meta: 'no configurado', channel: attribution?.channel || null });
  }
  try {
    const r = await sendToMeta([event]);
    await markSent('physical_store');
    return res.status(200).json({ ok: true, events_received: r.events_received, channel: attribution?.channel || null, matched_web: Boolean(lead) });
  } catch (e) {
    console.error('CAPI ADMIN ERROR:', e.message);
    return res.status(500).json({ error: e.message });
  }
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).send('Method not allowed');
  if (req.query?.type === 'web') return handleWeb(req, res);
  return handleAdmin(req, res);
}
