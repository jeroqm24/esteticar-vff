// Seguimiento de origen y conversiones (Meta Pixel + Conversions API, deduplicados).
//
// 1. captureAttribution() se llama una vez al cargar: guarda de dónde llegó la persona
//    (fbclid, gclid, UTM, referrer) y le asigna un código corto `ref`.
// 2. track() envía el evento al Pixel y al servidor (/api/capi?type=web) con el mismo
//    event_id, para que Meta lo cuente una sola vez.
// 3. El `ref` viaja en el mensaje de WhatsApp ("Ref. web XXXXX"): así el bot sabe que
//    ese chat vino de la web y la venta posterior se puede atribuir al anuncio.

const KEY = "ec_attr";
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
const REF_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin 0/O ni 1/I

const read = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
};
const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* modo privado */ } };
const cookie = (name) => {
  if (typeof document === "undefined") return undefined;
  const hit = document.cookie.split("; ").find((c) => c.startsWith(name + "="));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : undefined;
};
const newRef = () => {
  const bytes = new Uint8Array(5);
  (window.crypto || {}).getRandomValues?.(bytes);
  return Array.from(bytes, (b) => REF_CHARS[b % REF_CHARS.length]).join("");
};

export function captureAttribution() {
  if (typeof window === "undefined") return null;
  const p = new URLSearchParams(window.location.search);
  const now = Date.now();
  const prev = read();

  const utm = {};
  UTM_KEYS.forEach((k) => { const v = p.get(k); if (v) utm[k] = v.slice(0, 150); });
  const fbclid = p.get("fbclid");
  const gclid = p.get("gclid");
  const ref = document.referrer && !document.referrer.includes(window.location.host) ? document.referrer.slice(0, 300) : "";
  const isNewTouch = Boolean(fbclid || gclid || Object.keys(utm).length || ref);

  let attr = prev || { ref: newRef(), first_seen: now };
  if (!attr.ref) attr.ref = newRef();
  if (isNewTouch || !prev) {
    // Último toque con información: reemplaza la campaña anterior, conserva ref y first_seen.
    attr = {
      ref: attr.ref,
      first_seen: attr.first_seen || now,
      last_touch: now,
      ...utm,
      // El canal se decide solo con el último toque; fbc se conserva aparte para que Meta empareje.
      fbclid: fbclid || undefined,
      // Formato oficial de Meta: fb.1.<ms>.<fbclid> (sin modificar el fbclid).
      fbc: fbclid ? `fb.1.${now}.${fbclid}` : attr.fbc,
      gclid: gclid || undefined,
      referrer: ref || (prev ? attr.referrer : ""),
      landing: (window.location.pathname + window.location.search).slice(0, 300),
    };
  }
  if (attr.fbc && !cookie("_fbc")) {
    document.cookie = `_fbc=${attr.fbc}; max-age=${90 * 86400}; path=/; SameSite=Lax`;
  }
  save(attr);
  return attr;
}

export function getAttribution() {
  const a = read() || {};
  return { ...a, fbp: cookie("_fbp"), fbc: cookie("_fbc") || a.fbc };
}

export const webRef = () => (read() || {}).ref || "";

/** Texto que se agrega al final de los mensajes de WhatsApp que salen de la web. */
export const refSuffix = () => (webRef() ? `\n\nRef. web ${webRef()}` : "");

/** Canal legible para reportes. Debe coincidir con channelOf() en api/capi.js. */
export function channelOf(a = {}) {
  const src = (a.utm_source || "").toLowerCase();
  const med = (a.utm_medium || "").toLowerCase();
  const refr = (a.referrer || "").toLowerCase();
  const paid = /paid|cpc|ppc|ads?$/.test(med);
  if (a.gclid) return "Anuncios Google";
  if (/^(fb|facebook|ig|instagram|meta)$/.test(src)) return paid || a.fbclid ? "Anuncios Meta" : "Meta orgánico";
  if (src === "google") return paid ? "Anuncios Google" : "Google";
  if (src) return src;
  if (a.fbclid) return "Anuncios Meta";
  if (refr.includes("google.")) return "Google orgánico";
  if (refr.includes("instagram.")) return "Instagram orgánico";
  if (refr.includes("facebook.")) return "Facebook orgánico";
  if (refr) return "Otro sitio";
  return "Directo";
}

const ALLOWED = new Set(["Contact", "AddToCart", "InitiateCheckout", "Schedule", "Lead", "ViewContent", "FindLocation"]);

/**
 * Envía un evento estándar a Meta por navegador y servidor con el mismo event_id.
 * customData: { value, currency, content_name, num_items }
 * user: { phone, name } — solo cuando la persona lo escribió (reserva). Se cifra en el servidor.
 */
export function track(eventName, customData = {}, user = null) {
  if (typeof window === "undefined" || !ALLOWED.has(eventName)) return;
  const eventId = `${eventName}.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 8)}`;
  const data = { currency: "COP", ...customData };
  if (Array.isArray(data.content_ids) && data.content_ids.length) {
    data.content_type = "product";
    data.contents = data.content_ids.map((id) => ({ id, quantity: 1 }));
  }

  if (typeof window.fbq === "function") {
    window.fbq("track", eventName, data, { eventID: eventId });
  }

  const a = getAttribution();
  const body = JSON.stringify({
    event_name: eventName,
    event_id: eventId,
    event_source_url: window.location.href.slice(0, 500),
    custom_data: data,
    fbp: a.fbp,
    fbc: a.fbc,
    ref: a.ref,
    attribution: a,
    user: user || undefined,
  });
  try {
    fetch("/api/capi?type=web", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch { /* nunca bloquear la interfaz por el seguimiento */ }
}
