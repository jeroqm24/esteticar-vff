// api/_lib/wa.js — mensajes automáticos de WhatsApp (Cloud API) para las reservas web.
// Fuera de la ventana de 24 h Meta solo deja enviar plantillas aprobadas, así que:
//   1) se intenta con la plantilla; 2) si aún no está aprobada, texto libre (sirve si el cliente
//   escribió en las últimas 24 h); 3) si nada funciona, devuelve false y el panel abre WhatsApp a mano.
// Las plantillas se crean solas en la cuenta de WhatsApp la primera vez (quedan en revisión de Meta).

const GRAPH = 'https://graph.facebook.com/v20.0';
const WA_TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

export const TEMPLATES = {
  reserva_web_recibida: {
    text: 'Hola {{1}}, recibimos tu reserva en Esteticar Manizales.\n\nServicio: {{2}}\nFecha: {{3}}\nCódigo: {{4}}\n\nEstamos revisando tu comprobante de pago y te confirmamos por este medio. Gracias por reservar con nosotros.',
    example: ['Laura', 'Tratamiento 3 en 1 a Máquina', 'lunes 21 de diciembre, 10:00 a.m.', 'WEB-K7P2QX'],
  },
  reserva_web_confirmada: {
    text: 'Hola {{1}}, verificamos tu pago y tu reserva quedó confirmada.\n\nServicio: {{2}}\nFecha: {{3}}\nEntrega: {{4}}\n\nSigue el estado de tu vehículo aquí: {{5}}\n\nGracias por confiar en Esteticar Manizales.',
    example: ['Laura', 'Tratamiento 3 en 1 a Máquina', 'lunes 21 de diciembre, 10:00 a.m.', 'Recogemos en Calle 51 #16-95', 'https://www.esteticarmanizales.com/mi-carro/abc123'],
  },
  reserva_web_pago_rechazado: {
    text: 'Hola {{1}}, no pudimos verificar el pago de tu reserva {{2}}. Por favor responde este mensaje con el comprobante de la transferencia y lo revisamos de nuevo.',
    example: ['Laura', 'WEB-K7P2QX'],
  },
};

export const waTo = (phone) => {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length === 10 && d.startsWith('3')) d = '57' + d;
  return d;
};

const fill = (text, params) => text.replace(/\{\{(\d+)\}\}/g, (_, i) => params[Number(i) - 1] ?? '');

// Cuenta de WhatsApp Business de Esteticar (Meta → app Esteticar Bot → Paso 2, "Messaging Account ID"). No es una clave.
const KNOWN_WABA = '1021022813580961';
let wabaCache = null;
// Orden: variable de Vercel → el ID guardado desde el panel → averiguarlo con la llave de WhatsApp
async function getWabaId(stored) {
  if (process.env.WHATSAPP_WABA_ID) return process.env.WHATSAPP_WABA_ID;
  if (stored) return stored;
  if (KNOWN_WABA) return KNOWN_WABA;
  if (wabaCache) return wabaCache;
  try {
    const r = await fetch(`${GRAPH}/debug_token?input_token=${WA_TOKEN}&access_token=${WA_TOKEN}`);
    const j = await r.json();
    const scopes = j.data?.granular_scopes || [];
    const pick = (name) => scopes.find((s) => s.scope === name)?.target_ids?.[0];
    wabaCache = pick('whatsapp_business_management') || pick('whatsapp_business_messaging') || null;
  } catch (_) { /* sigue con el otro método */ }
  if (!wabaCache) wabaCache = await findWabaByBusiness().catch(() => null);
  return wabaCache;
}

// Docs Meta: GET /{user-id}/businesses y GET /{business-id}/owned_whatsapp_business_accounts
// (y client_whatsapp_business_accounts). Si hay varias cuentas, se elige la que tiene nuestro número.
async function findWabaByBusiness() {
  if (!WA_TOKEN) return null;
  const get = async (path) => {
    const r = await fetch(`${GRAPH}/${path}`, { headers: { Authorization: `Bearer ${WA_TOKEN}` } });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j.data || [] : [];
  };
  const wabas = [];
  for (const b of await get('me/businesses?fields=id&limit=50')) {
    for (const edge of ['owned_whatsapp_business_accounts', 'client_whatsapp_business_accounts']) {
      for (const w of await get(`${b.id}/${edge}?fields=id&limit=50`)) if (!wabas.includes(w.id)) wabas.push(w.id);
    }
  }
  if (wabas.length <= 1 || !PHONE_ID) return wabas[0] || null;
  for (const w of wabas) {
    const phones = await get(`${w}/phone_numbers?fields=id&limit=50`);
    if (phones.some((p) => String(p.id) === String(PHONE_ID))) return w;
  }
  return wabas[0];
}

/** Comprueba que un ID de cuenta de WhatsApp Business sirve con nuestra llave. */
export async function checkWaba(id) {
  if (!WA_TOKEN) return { ok: false, error: 'Falta la llave de WhatsApp (WHATSAPP_TOKEN)' };
  const r = await fetch(`${GRAPH}/${id}/message_templates?fields=name&limit=1`, { headers: { Authorization: `Bearer ${WA_TOKEN}` } });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true } : { ok: false, error: j.error?.error_user_msg || j.error?.message || `Error ${r.status}` };
}

/** Estado de nuestras plantillas en Meta: { nombre: 'APPROVED' | 'PENDING' | ... | null } */
export async function templateStatus(stored) {
  const waba = await getWabaId(stored);
  if (!waba || !WA_TOKEN) return { waba: null, templates: {} };
  const r = await fetch(`${GRAPH}/${waba}/message_templates?fields=name,status,language&limit=200`, { headers: { Authorization: `Bearer ${WA_TOKEN}` } });
  const j = await r.json().catch(() => ({}));
  const out = {};
  for (const name of Object.keys(TEMPLATES)) out[name] = (j.data || []).find((t) => t.name === name)?.status || null;
  return { waba, templates: out, error: j.error?.message };
}

/** Crea en Meta las plantillas que falten (categoría UTILITY, español). */
export async function ensureTemplates(stored) {
  const { waba, templates } = await templateStatus(stored);
  if (!waba) return { waba: null, created: [], error: 'Falta el ID de la cuenta de WhatsApp Business: pégalo en Ajustes' };
  const created = [], errors = [];
  for (const [name, t] of Object.entries(TEMPLATES)) {
    if (templates[name]) continue;
    const r = await fetch(`${GRAPH}/${waba}/message_templates`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name, language: 'es', category: 'UTILITY',
        components: [{ type: 'BODY', text: t.text, example: { body_text: [t.example] } }],
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) created.push(name); else errors.push(`${name}: ${j.error?.error_user_msg || j.error?.message || r.status}`);
  }
  return { waba, created, errors };
}

/** Envía un mensaje de reserva. Devuelve { sent, via } */
export async function sendReservaMsg(phone, name, params) {
  if (!WA_TOKEN || !PHONE_ID) return { sent: false, via: null };
  const to = waTo(phone);
  const post = (body) => fetch(`${GRAPH}/${PHONE_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, ...body }),
  });
  // Gratis primero: mensaje normal. Solo funciona si el cliente escribió en las últimas 24 h
  // (Meta no cobra). Las plantillas sí tienen costo, así que solo se usan si se activan a propósito
  // con la variable WA_PAID_TEMPLATES=1 en Vercel.
  try {
    const r = await post({ type: 'text', text: { body: fill(TEMPLATES[name].text, params) } });
    if (r.ok) return { sent: true, via: 'text' };
  } catch (_) {}
  if (process.env.WA_PAID_TEMPLATES !== '1') return { sent: false, via: null };
  try {
    const r = await post({
      type: 'template',
      template: { name, language: { code: 'es' }, components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: String(p || '-').slice(0, 300) })) }] },
    });
    if (r.ok) return { sent: true, via: 'template' };
    const j = await r.json().catch(() => ({}));
    console.warn('[wa] plantilla', name, 'no enviada:', j.error?.message);
    // La plantilla no existe todavía: se crea para que Meta la revise.
    if (/does not exist|132001/i.test(JSON.stringify(j.error || ''))) ensureTemplates().catch(() => {});
  } catch (e) { console.warn('[wa] plantilla error', e.message); }
  return { sent: false, via: null };
}
