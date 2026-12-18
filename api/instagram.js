// api/instagram.js
// Conexión de Instagram (Instagram API con Instagram Login) en un solo endpoint.
// Rutas (via rewrites en vercel.json):
//   /api/ig-auth     → action=auth     — inicia la conexión (el dueño entra con su Instagram)
//   /api/ig-callback → action=callback — recibe el código, guarda la llave y suscribe la cuenta a los mensajes
//   /api/ig-refresh  → action=refresh  — renueva la llave (cron semanal) y avisa por Telegram si algo falla
//   /api/instagram?action=status       — estado de la conexión para el panel (sin datos sensibles)
//
// Reglas de Meta (documentación oficial, Instagram Platform):
//  · La llave larga dura 60 días. Se puede renovar si tiene al menos 24 h y no ha vencido.
//    Si vence, ya no se puede renovar: hay que volver a conectar la cuenta.
//  · Para recibir mensajes hay que suscribir la cuenta: POST /me/subscribed_apps?subscribed_fields=messages
import { createClient } from '@supabase/supabase-js';

const IG_APP_ID       = process.env.IG_APP_ID;
const IG_APP_SECRET   = process.env.IG_APP_SECRET;
const IG_REDIRECT_URI = process.env.IG_REDIRECT_URI;
const IG_API          = 'https://graph.instagram.com/v27.0';
const TG_TOKEN        = process.env.TELEGRAM_BOT_TOKEN;
const TG_CHAT_ID      = process.env.TELEGRAM_CHAT_ID;
const RECONNECT_URL   = 'https://www.esteticarmanizales.com/api/ig-auth';

const supabase = () => createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY
);

const notifyTelegram = async (text) => {
  if (!TG_TOKEN || !TG_CHAT_ID) return;
  try {
    await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TG_CHAT_ID, text, parse_mode: 'HTML', disable_web_page_preview: true }),
    });
  } catch (_) {}
};

// Suscribe la cuenta para que Meta envíe los mensajes de Instagram al bot
const subscribeMessages = async (token) => {
  try {
    const r = await fetch(`${IG_API}/me/subscribed_apps?subscribed_fields=messages&access_token=${encodeURIComponent(token)}`, { method: 'POST' });
    const j = await r.json().catch(() => ({}));
    return j.success === true ? { ok: true } : { ok: false, error: j.error?.message || JSON.stringify(j) };
  } catch (e) { return { ok: false, error: e.message }; }
};

const page = (title, body, ok = true) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F7F5F0;font-family:system-ui,-apple-system,sans-serif;color:#141210}main{max-width:420px;margin:24px;padding:28px;border-radius:22px;background:#fff;box-shadow:0 20px 50px -25px rgba(20,18,16,.35)}h1{font-size:22px;margin:0 0 10px}p{font-size:16px;line-height:1.5;color:#4a443d;margin:8px 0}.s{display:inline-block;margin-bottom:14px;padding:6px 12px;border-radius:99px;font-size:13px;font-weight:700;background:${ok ? '#EFF8F2;color:#17603a' : '#FDECEA;color:#9b2c20'}}a{color:#141210;font-weight:700}</style></head>
<body><main><span class="s">${ok ? 'Conectado' : 'No se pudo conectar'}</span><h1>${title}</h1>${body}</main></body></html>`;

// ── auth: redirige a Instagram para conectar la cuenta ─────────────
async function handleAuth(req, res) {
  const authUrl = new URL('https://www.instagram.com/oauth/authorize');
  authUrl.searchParams.set('client_id',     IG_APP_ID);
  authUrl.searchParams.set('redirect_uri',  IG_REDIRECT_URI);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope',         'instagram_business_basic,instagram_business_manage_messages');
  return res.redirect(302, authUrl.toString());
}

// ── callback: código → llave de 60 días → guardar → suscribir mensajes ─
async function handleCallback(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const { code, error } = req.query;
  if (error || !code) {
    return res.status(400).send(page('Instagram no quedó conectado', `<p>Instagram respondió: ${String(error || 'no llegó el código').replace(/</g, '&lt;')}.</p><p><a href="${RECONNECT_URL}">Intentar de nuevo</a></p>`, false));
  }

  // Paso 1: código → llave corta (1 h)
  const shortRes = await fetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id:     IG_APP_ID,
      client_secret: IG_APP_SECRET,
      grant_type:    'authorization_code',
      redirect_uri:  IG_REDIRECT_URI,
      code,
    }),
  });
  const shortData = await shortRes.json();
  if (!shortData.access_token) {
    console.error('[IG] llave corta:', JSON.stringify(shortData));
    return res.status(500).send(page('Instagram no quedó conectado', `<p>Meta no entregó el permiso. Vuelve a intentarlo y acepta todos los permisos que pide.</p><p><a href="${RECONNECT_URL}">Intentar de nuevo</a></p>`, false));
  }

  // Paso 2: llave corta → llave larga (60 días)
  const longRes = await fetch(
    `https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${IG_APP_SECRET}&access_token=${shortData.access_token}`
  );
  const longData = await longRes.json();
  if (!longData.access_token) {
    console.error('[IG] llave larga:', JSON.stringify(longData));
    return res.status(500).send(page('Instagram no quedó conectado', `<p>No se pudo obtener la llave de 60 días. Vuelve a intentarlo.</p><p><a href="${RECONNECT_URL}">Intentar de nuevo</a></p>`, false));
  }

  // Paso 3: guardar en Supabase
  const db = supabase();
  const expiresAt = new Date(Date.now() + longData.expires_in * 1000).toISOString();
  const { error: dbErr } = await db.from('ig_tokens').upsert({
    ig_user_id:   String(shortData.user_id),
    access_token: longData.access_token,
    expires_at:   expiresAt,
    updated_at:   new Date().toISOString(),
  }, { onConflict: 'ig_user_id' });
  if (dbErr) {
    console.error('[IG] guardar:', dbErr.message);
    return res.status(500).send(page('Instagram no quedó conectado', '<p>No se pudo guardar la conexión. Vuelve a intentarlo en un momento.</p>', false));
  }

  // Paso 4: suscribir la cuenta a los mensajes (sin esto, Meta no envía los DMs al bot)
  const sub = await subscribeMessages(longData.access_token);
  const until = new Date(expiresAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });
  if (!sub.ok) {
    console.error('[IG] suscripción:', sub.error);
    await notifyTelegram(`⚠️ <b>Instagram</b>: la cuenta se conectó, pero Meta no aceptó la suscripción a mensajes.\n\n${String(sub.error).slice(0, 300)}`);
    return res.status(200).send(page('Falta un paso en Meta', `<p>La cuenta quedó conectada, pero Meta no aceptó recibir los mensajes. Suele pasar cuando la app de Meta no está publicada (modo Live) o le falta el permiso de mensajes.</p><p>Detalle de Meta: ${String(sub.error).replace(/</g, '&lt;').slice(0, 300)}</p>`, false));
  }
  await notifyTelegram(`✅ <b>Instagram conectado</b>. Los mensajes directos vuelven a recibir el enlace para reservar. La conexión se renueva sola (vence el ${until} si no se renueva).`);
  return res.status(200).send(page('Instagram conectado', `<p>Los mensajes directos de Instagram ya llegan al panel y reciben al instante el enlace para reservar en la página.</p><p>La conexión se renueva sola cada semana. Puedes cerrar esta ventana.</p>`));
}

// ── refresh: renueva la llave (cron semanal) y avisa si algo falla ──
async function handleRefresh(req, res) {
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).end();
  }
  const db = supabase();
  const { data: tokens } = await db.from('ig_tokens').select('*');
  if (!tokens?.length) {
    await notifyTelegram(`⚠️ <b>Instagram desconectado</b>: no hay ninguna cuenta conectada, así que los mensajes directos no reciben respuesta.\n\nPara conectarla, abre este enlace y entra con la cuenta de Instagram de Esteticar:\n${RECONNECT_URL}`);
    return res.status(200).json({ ok: false, msg: 'No hay tokens' });
  }

  const results = [];
  for (const row of tokens) {
    const r = await fetch(
      `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${row.access_token}`
    );
    const data = await r.json().catch(() => ({}));
    if (data.access_token) {
      const expiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString();
      await db.from('ig_tokens').update({
        access_token: data.access_token,
        expires_at:   expiresAt,
        updated_at:   new Date().toISOString(),
      }).eq('ig_user_id', row.ig_user_id);
      // Asegura que la cuenta siga suscrita a los mensajes
      const sub = await subscribeMessages(data.access_token);
      if (!sub.ok) {
        await notifyTelegram(`⚠️ <b>Instagram</b>: la conexión sigue vigente, pero Meta no está enviando los mensajes directos.\n\nDetalle de Meta: ${String(sub.error).slice(0, 300)}\n\nPara arreglarlo, abre este enlace y entra con el Instagram de Esteticar:\n${RECONNECT_URL}`);
      }
      results.push({ ig_user_id: row.ig_user_id, ok: true, expires_at: expiresAt, subscribed: sub.ok, sub_error: sub.ok ? undefined : sub.error });
    } else {
      results.push({ ig_user_id: row.ig_user_id, ok: false, error: data.error?.message || 'sin respuesta' });
    }
  }
  if (!results.some((x) => x.ok)) {
    await notifyTelegram(`⚠️ <b>Instagram desconectado</b>: la conexión venció o Meta la cerró, así que los mensajes directos no reciben respuesta.\n\nPara reconectar, abre este enlace y entra con la cuenta de Instagram de Esteticar (toma 1 minuto):\n${RECONNECT_URL}`);
  }
  return res.status(200).json({ ok: results.some((x) => x.ok), results });
}

// ── status: ¿Instagram está conectado? (para el panel) ──────────────
async function handleStatus(req, res) {
  const { data } = await supabase().from('ig_tokens').select('expires_at, updated_at').order('updated_at', { ascending: false }).limit(1);
  const row = data?.[0];
  const connected = !!row && new Date(row.expires_at).getTime() > Date.now();
  return res.status(200).json({ connected, expires_at: row?.expires_at || null, reconnect_url: RECONNECT_URL });
}

export default async function handler(req, res) {
  const action = req.query.action;
  if (action === 'auth')     return handleAuth(req, res);
  if (action === 'callback') return handleCallback(req, res);
  if (action === 'refresh')  return handleRefresh(req, res);
  if (action === 'status')   return handleStatus(req, res);
  return res.status(404).send('Acción no reconocida');
}
