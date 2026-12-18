// Venta (Purchase) a Meta por la API de Conversiones, al aprobar el pago de una reserva web.
//
// Según la documentación oficial de Meta (parameters/server-event, customer-information-parameters,
// deduplicate-pixel-and-server-events):
//  - action_source "website" exige event_source_url y client_user_agent.
//  - event_time puede tener hasta 7 días de antigüedad.
//  - fbc y fbp se envían sin cifrar; teléfono y nombre cifrados con SHA-256.
//  - event_id estable por pedido: si se envía dos veces en 48 h, Meta conserva solo una.
import crypto from 'crypto';
import { SERVICES } from '../../src/lib/constants.js';

/** IDs de servicio a partir del texto "Servicio A + Servicio B" (los mismos que usa la página). */
export const contentIdsOf = (text) => {
  const names = String(text || '').split('+').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const ids = names.map((n) => SERVICES.find((s) => s.name.toLowerCase() === n)?.id).filter(Boolean);
  return [...new Set(ids)];
};

const PIXEL = process.env.META_PIXEL_ID;
const TOKEN = process.env.META_CAPI_TOKEN;
const TEST_CODE = process.env.META_TEST_EVENT_CODE;
const GRAPH = process.env.META_GRAPH_VERSION || 'v27.0';
const SITE = process.env.SITE_URL || 'https://www.esteticarmanizales.com';

const sha = (v) => [crypto.createHash('sha256').update(String(v)).digest('hex')];
const normPhone = (raw) => {
  let d = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  if (d.length === 10 && d.startsWith('3')) d = '57' + d;
  return d.length >= 11 ? d : '';
};
const normEmail = (s) => { const e = String(s || '').trim().toLowerCase(); return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) ? e : ''; };
// Con recogida el servicio se "entrega" en la casa del cliente; si no, en el taller.
const deliveryOf = (a) => (/recog|entreg/i.test(a.traslado || '') && !/traigo y recojo/i.test(a.traslado || '') ? 'home_delivery' : 'in_store');
const normName = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\s]/gu, '').trim();

/** Señales del navegador que se guardan al reservar, para que la venta se atribuya al anuncio. */
export function browserSignals(req, body = {}) {
  const ok = (v, n) => (typeof v === 'string' && v.startsWith('fb.') ? v.slice(0, n) : undefined);
  return {
    ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || undefined,
    ua: String(req.headers['user-agent'] || '').slice(0, 400) || undefined,
    fbc: ok(body.fbc, 300),
    fbp: ok(body.fbp, 100),
    // Solo la página oficial (el dominio verificado en Meta)
    url: typeof body.page_url === 'string' && /^https:\/\/(www\.)?esteticarmanizales\.com(\/|$)/.test(body.page_url) ? body.page_url.slice(0, 500) : undefined,
  };
}

/**
 * Envía la venta a Meta. value = valor completo del servicio (sin recogida ni entrega).
 * lead (opcional) = fila de web_leads para completar fbc/fbp/ip si la reserva no los trae.
 */
export async function sendPurchase(appt, value, lead = null) {
  if (!PIXEL || !TOKEN) return { sent: false, reason: 'Meta no configurado' };
  const amount = Math.round(Number(value) || 0);
  if (!amount) return { sent: false, reason: 'Sin valor' };

  const sig = appt.attribution?.meta || {};
  const ua = sig.ua || lead?.user_agent || undefined;
  const phone = normPhone(appt.client_phone) || normPhone(lead?.phone);
  const [first, ...rest] = normName(appt.client_name).split(/\s+/).filter(Boolean);
  const ref = appt.attribution?.ref;
  const email = normEmail(appt.client_email);

  const event = {
    event_name: 'Purchase',
    event_time: Math.floor(Date.now() / 1000),
    event_id: `purchase-${appt.id}`,
    // La compra se hizo en la página; si no tenemos el navegador (requisito de "website"), va como "other".
    action_source: ua ? 'website' : 'other',
    event_source_url: ua ? (sig.url || `${SITE}/`) : undefined,
    user_data: {
      client_user_agent: ua,
      client_ip_address: sig.ip || lead?.client_ip || undefined,
      fbc: sig.fbc || lead?.fbc || undefined,
      fbp: sig.fbp || lead?.fbp || undefined,
      ph: phone ? sha(phone) : undefined,
      fn: first ? sha(first) : undefined,
      ln: rest.length ? sha(rest.join(' ')) : undefined,
      em: email ? sha(email) : undefined,
      ct: sha('manizales'),
      st: sha('caldas'),
      country: sha('co'),
      external_id: ref ? sha(ref) : undefined,
    },
    custom_data: {
      currency: 'COP',
      value: amount,
      content_name: appt.service,
      content_type: 'product',
      content_ids: contentIdsOf(appt.service),
      contents: contentIdsOf(appt.service).map((id) => ({ id, quantity: 1 })),
      order_id: appt.confirmation_code || String(appt.id),
      delivery_category: deliveryOf(appt),
    },
  };

  const payload = { data: [event] };
  if (TEST_CODE) payload.test_event_code = TEST_CODE;
  try {
    const r = await fetch(`https://graph.facebook.com/${GRAPH}/${PIXEL}/events?access_token=${TOKEN}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const j = await r.json();
    if (j.error) throw new Error(j.error.message);
    return { sent: true, source: event.action_source, events_received: j.events_received };
  } catch (e) {
    console.error('[Meta Purchase]', e.message);
    return { sent: false, reason: e.message };
  }
}

// ─── Ventas que nacen en WhatsApp (anuncios "Enviar mensaje") ─────────────
// Conversions API for Business Messaging (docs oficiales de Meta):
//  - action_source "business_messaging" + messaging_channel "whatsapp".
//  - user_data lleva whatsapp_business_account_id y ctwa_clid (llega en messages[].referral.ctwa_clid).
//  - Se envía al dataset ligado a la cuenta de WhatsApp: POST /{WABA_ID}/dataset lo crea o devuelve el existente.
//  - Meta NO deduplica estos eventos: por eso cada cita guarda qué evento ya se envió.
const WA_TOKEN = process.env.WHATSAPP_TOKEN;
const WABA_ID = process.env.WHATSAPP_WABA_ID || '1021022813580961';
let waDataset = process.env.META_WA_DATASET_ID || null;

async function getWaDataset() {
  if (waDataset) return waDataset;
  if (!WA_TOKEN) return null;
  try {
    const r = await fetch(`https://graph.facebook.com/${GRAPH}/${WABA_ID}/dataset?access_token=${WA_TOKEN}`, { method: 'POST' });
    const j = await r.json();
    waDataset = j.id || j.dataset_id || null;
    if (!waDataset) console.error('[Meta WA dataset]', j.error?.message || JSON.stringify(j).slice(0, 200));
  } catch (e) { console.error('[Meta WA dataset]', e.message); }
  return waDataset;
}

/** Evento de una conversación de WhatsApp que vino de un anuncio (Purchase, LeadSubmitted, QualifiedLead…). */
export async function sendWhatsAppEvent(eventName, appt, value = 0) {
  const clid = appt.attribution?.ctwa_clid;
  if (!clid) return { sent: false, reason: 'Sin ctwa_clid' };
  const dataset = await getWaDataset();
  if (!dataset) return { sent: false, reason: 'Sin dataset de WhatsApp' };
  const phone = normPhone(appt.client_phone);
  const [first, ...rest] = normName(appt.client_name).split(/\s+/).filter(Boolean);
  const amount = Math.round(Number(value) || 0);
  const event = {
    event_name: eventName,
    event_time: Math.floor(Date.now() / 1000),
    action_source: 'business_messaging',
    messaging_channel: 'whatsapp',
    user_data: {
      whatsapp_business_account_id: WABA_ID,
      ctwa_clid: clid,
      ph: phone ? sha(phone) : undefined,
      fn: first ? sha(first) : undefined,
      ln: rest.length ? sha(rest.join(' ')) : undefined,
      ct: sha('manizales'),
      st: sha('caldas'),
      country: sha('co'),
    },
    custom_data: amount ? {
      currency: 'COP', value: amount,
      content_name: appt.service,
      content_ids: contentIdsOf(appt.service),
      order_id: appt.confirmation_code || String(appt.id),
      delivery_category: deliveryOf(appt),
    } : undefined,
  };
  const payload = { data: [event] };
  if (TEST_CODE) payload.test_event_code = TEST_CODE;
  try {
    const r = await fetch(`https://graph.facebook.com/${GRAPH}/${dataset}/events?access_token=${WA_TOKEN}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const j = await r.json();
    if (j.error) throw new Error(j.error.message);
    return { sent: true, source: 'business_messaging', events_received: j.events_received };
  } catch (e) {
    console.error('[Meta WA ' + eventName + ']', e.message);
    return { sent: false, reason: e.message };
  }
}
