import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import { db } from "../lib/storage";
import { VEHICLE_LABEL } from "../lib/constants";
import LoyaltyCard from "./v2/LoyaltyCard";
import { supabase } from "../lib/supabase";
import { track, getAttribution, channelOf } from "../lib/track";
import { sumHours, estimateDelivery, parseAgenda, fmtDate, fmtHour, hourOf } from "../lib/agenda";

// Reserva en 3 pasos: 1) día y hora  2) datos y recogida → se guarda la reserva  3) pago del anticipo con comprobante.
// Como un pedido "esperando comprobante": la reserva existe antes del pago, y el comprobante se adjunta después.
// Por la web la recogida y la entrega son gratis.

const PICKUP = {
  home: { label: "Recogida y entrega a domicilio", title: "Recógemelo en casa", note: "Lo recogemos y te lo devolvemos" },
  shop: { label: "Traigo y recojo mi vehículo", title: "Yo lo llevo al taller", note: "Carrera 27 #48-26, Manizales" },
};
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const money = (n) => "$" + Number(n || 0).toLocaleString("es-CO");

// Pide algo al servidor sin quedarse esperando para siempre: con internet flojo, corta y avisa.
const ask = async (path, opts = {}, ms = 15000) => {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(path, { ...opts, signal: ctl.signal });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error || "error"), { status: r.status });
    return j;
  } finally { clearTimeout(t); }
};
const post = (body) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** Lo mismo, con dos intentos más si falla (solo para leer) */
const askAgain = async (path) => {
  for (let i = 0; ; i++) {
    try { return await ask(path, {}, 12000); } catch (e) { if (i >= 2) throw e; await pause(700 * (i + 1)); }
  }
};
const slotsPath = (hours) => `/api/appointments?action=availability&days=14&hours=${hours}`;
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heic", "application/pdf": "pdf" };

const FieldMsg = ({ id, text }) => (text ? <p id={`${id}-msg`} role="alert" className="mt-2 text-[14px] font-medium text-red-700">{text}</p> : null);

export default function BookingPanel({ isOpen, onClose, services, onRemoveService, vehicleType }) {
  const [step, setStep] = useState(1);
  // Si quita todos los servicios, vuelve al inicio
  useEffect(() => { if (!services.length && step > 1) setStep(1); }, [services.length, step]);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pickup, setPickup] = useState("home");
  const [address, setAddress] = useState("");
  const [pagos, setPagos] = useState(null);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [slotsKey, setSlotsKey] = useState(0); // cambia para volver a pedir los cupos
  const [result, setResult] = useState(null);
  const [paid, setPaid] = useState(false);
  const [checking, setChecking] = useState(false);   // pantalla "verificando tu pago"
  const [verify, setVerify] = useState(null);        // respuesta de la verificación automática

  const uploaded = useRef(null); // comprobante ya subido: si toca elegir otra hora, no se pide de nuevo

  useEffect(() => {
    if (!isOpen || pagos) return;
    let alive = true;
    askAgain("/api/appointments?action=payment-info").then((j) => alive && setPagos(j)).catch(() => {});
    return () => { alive = false; };
  }, [isOpen, pagos]);

  // Agregó otro servicio después de elegir la hora: el trabajo dura más y hay que revisar que quepa
  const hours = sumHours(services);
  const hoursRef = useRef(hours);
  useEffect(() => {
    if (hours > hoursRef.current && step > 1 && !result) setStep(1);
    hoursRef.current = hours;
  }, [hours]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = services.reduce((sum, s) => sum + s.price, 0);
  const quote = services.some((s) => s.cotizacion); // algo va a cotización
  const totalText = quote ? (total > 0 ? `${money(total)} + cotización` : "A cotizar") : money(total);
  const pct = pagos?.deposit_pct || 10;
  const deposit = Math.round((total * pct) / 100);
  const payReady = !!(pagos && (pagos.nequi || pagos.breb || pagos.bancolombia)) && deposit > 0;
  const lastStep = payReady || (total > 0 && !pagos) ? 3 : 2;
  const confirmed = !!result && (!payReady || paid);

  // Lo que falta en cada paso, dicho en palabras: el botón nunca se queda apagado sin explicar por qué.
  const digits = phone.replace(/\D/g, "").length;
  const missing = {
    ...(name.trim().length > 1 ? {} : { "bk-name": "Escribe tu nombre." }),
    ...(digits >= 10 ? {} : { "bk-phone": digits ? "Ese número está incompleto: son 10 dígitos." : "Escribe tu número de WhatsApp." }),
    ...(pickup === "shop" || address.trim().length > 5 ? {} : { "bk-address": "Escribe la dirección y el barrio donde lo recogemos." }),
  };
  const [tried, setTried] = useState(false); // los avisos salen solo después de tocar "Continuar"
  const missOf = (id) => (tried && missing[id]) || "";

  const uploadReceipt = async () => {
    if (uploaded.current?.file === file) return uploaded.current.path;
    const ext = EXT[file.type] || (file.name.split(".").pop() || "jpg").toLowerCase();
    const j = await ask("/api/appointments?action=receipt-url", post({ ext }));
    const up = await Promise.race([
      supabase.storage.from("comprobantes").uploadToSignedUrl(j.path, j.token, file, { contentType: file.type || undefined }),
      pause(60000).then(() => ({ error: true })),
    ]);
    if (up.error) throw new Error("upload");
    uploaded.current = { file, path: j.path };
    return j.path;
  };

  // Sin comprobante no hay reserva: primero se sube el comprobante y luego se crea la reserva con él.
  const sendReceipt = async () => {
    setLoading(true); setError("");
    let receipt_path;
    try { receipt_path = await uploadReceipt(); }
    catch (e) {
      setError(e?.status === 400 ? "Ese archivo no se puede leer. Sube una captura de pantalla o un PDF del pago." : "No pudimos subir el comprobante. Revisa tu conexión y toca de nuevo: tu pago no se pierde.");
      setLoading(false); return;
    }
    await submit(receipt_path);
  };

  const submit = async (receipt_path = null) => {
    setLoading(true); setError("");
    const a = getAttribution();
    const attribution = {
      ref: a.ref, utm_source: a.utm_source, utm_medium: a.utm_medium, utm_campaign: a.utm_campaign,
      utm_content: a.utm_content, utm_term: a.utm_term, fbclid: a.fbclid, gclid: a.gclid,
      referrer: a.referrer, landing: a.landing, first_seen: a.first_seen, last_touch: a.last_touch,
      // Cookies de Meta y página: con esto la venta aprobada se atribuye al anuncio
      fbp: a.fbp, fbc: a.fbc, page_url: window.location.href.slice(0, 500),
    };
    attribution.channel = channelOf(attribution);
    const serviceNames = services.map((s) => s.name).join(" + ");
    try {
      const res = await db.appointments.book({
        service_ids: services.map((s) => s.id), service: serviceNames,
        vehicle_type: VEHICLE_LABEL[vehicleType] || "Carro",
        date, time, price_display: totalText,
        traslado: PICKUP[pickup].label, address: pickup === "home" ? address.trim() : "",
        client_name: name.trim(), client_phone: phone.trim(), receipt_path, attribution,
      });
      track("Schedule", { value: total, content_name: serviceNames, num_items: services.length, content_ids: services.map((s) => s.id) }, { phone, name });
      setResult(res || {});
      if (receipt_path && res?.confirmation_code) {
        // Verificación automática del comprobante (la reserva ya quedó guardada con él)
        setChecking(true);
        const started = Date.now();
        let j = {};
        try {
          j = await ask("/api/appointments?action=attach-receipt", post({ code: res.confirmation_code, phone, receipt_path }), 45000);
        } catch { j = {}; }
        // Dejar ver la animación completa aunque la respuesta llegue rápido
        await new Promise((ok) => setTimeout(ok, Math.max(0, 3200 - (Date.now() - started))));
        setVerify(j);
        setPaid(true);
        setChecking(false);
      }
    } catch (e) {
      const msg = e?.message || "";
      if (/ocupar|hora ya pas/.test(msg)) {
        // Ese cupo ya no está: volver al calendario con los cupos al día para elegir otro
        setTime(""); setSlotsKey((k) => k + 1); setStep(1);
        setError(receipt_path ? "Esa hora se acaba de ocupar. Tu pago está a salvo: elige otra hora y seguimos con el mismo comprobante." : msg);
      } else if (/comprobante/.test(msg) && !receipt_path) {
        setPagos(null); setError("Estamos cargando los datos para el pago. Toca de nuevo en un momento.");
      } else setError(receipt_path ? "No pudimos guardar tu reserva. Revisa tu conexión y toca de nuevo: tu pago no se pierde y no se cobra dos veces." : "No pudimos guardar tu reserva. Revisa tu conexión e intenta de nuevo.");
    } finally { setLoading(false); }
  };

  const reset = () => { uploaded.current = null; setVerify(null); setChecking(false); setPaid(false); setStep(1); setTried(false); setDate(""); setTime(""); setName(""); setPhone(""); setPickup("home"); setAddress(""); setFile(null); setError(""); setResult(null); };
  const close = () => { if (confirmed) reset(); onClose(); };
  // Antes de mostrar las cuentas: que la hora siga libre, para que nadie pague por un cupo que ya se fue
  const goPay = async () => {
    if (total > 0 && !pagos) {
      setLoading(true); setError("");
      resume.current = true;
      try { setPagos(await askAgain("/api/appointments?action=payment-info")); }
      catch { resume.current = false; setLoading(false); return setError("No cargaron los datos para el pago. Revisa tu conexión y toca de nuevo."); }
      setLoading(false);
      return; // con los datos listos, el efecto de abajo sigue solo
    }
    if (!payReady) return submit();
    setLoading(true); setError("");
    try {
      const j = await ask(slotsPath(hours), {}, 8000);
      const slot = j.days?.find((d) => d.date === date)?.slots.find((s) => s.time === time);
      if (!slot || slot.free < 1) {
        setTime(""); setSlotsKey((k) => k + 1); setStep(1); setLoading(false);
        return setError("Esa hora se acaba de ocupar. Elige otra, por favor.");
      }
    } catch { /* si no responde, el servidor lo revisa de nuevo al guardar */ }
    setLoading(false); setStep(3);
  };

  const resume = useRef(false);
  useEffect(() => { if (resume.current && pagos) { resume.current = false; goPay(); } }, [pagos]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = () => {
    if (step === 1) {
      if (!date || !time) return setError("Elige el día y la hora para continuar.");
      setError(""); setStep(2);
    } else if (step === 2) {
      const first = Object.keys(missing)[0];
      if (first) {
        setTried(true);
        const el = document.getElementById(first);
        el?.focus({ preventScroll: true });
        el?.parentElement.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
      goPay(); // con anticipo: primero el pago
    } else if (!file) setError("Sube la foto o captura del pago para reservar.");
    else sendReceipt();                  // paso 3: comprobante + reserva
  };

  const input = "h-14 w-full rounded-xl border border-black/[0.12] bg-white px-4 text-[16px] text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 focus:border-neutral-900";
  const inputOf = (id) => (missOf(id) ? input.replace("border-black/[0.12]", "border-red-600").replace("focus:border-neutral-900", "focus:border-red-600") : input);
  const aria = (id) => (missOf(id) ? { "aria-invalid": true, "aria-describedby": `${id}-msg` } : {});
  const label = "mb-2 block text-[14px] font-semibold text-neutral-800";
  const titles = ["¿Qué día te queda bien?", "¿A nombre de quién?", "Paga el 10 % y confirma"];

  return (
    <MotionConfig reducedMotion="user">
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={close} className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm" />
          <motion.div initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            role="dialog" aria-modal="true" aria-label="Reservar"
            className="fixed bottom-0 right-0 top-0 z-[70] flex w-full max-w-md flex-col bg-[#F7F5F0] font-body shadow-[-20px_0_60px_rgba(0,0,0,0.12)]">

            {/* Encabezado */}
            <div className="border-b border-black/[0.08] bg-white px-5 pb-4 pt-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#9A7009]">{checking ? "Un momento" : confirmed ? "Reserva recibida" : `Paso ${step} de ${lastStep}`}</p>
                  <h3 className="mt-1 font-heading text-[24px] font-bold leading-tight tracking-[-0.01em] text-[#141210]">
                    {checking ? "Verificando tu pago" : confirmed ? (verify?.verified ? "¡Dinero recibido!" : paid ? "Estamos revisando tu pago" : !payReady ? "¡Listo! Ya tienes tu cupo." : "Reserva registrada") : titles[step - 1]}
                  </h3>
                </div>
                <button onClick={close} aria-label="Cerrar"
                  className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[22px] text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">✕</button>
              </div>
              {!confirmed && !checking && (
                <div className="mt-4 flex gap-1.5" aria-hidden="true">
                  {Array.from({ length: lastStep }, (_, i) => (
                    <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i < step ? "bg-[#141210]" : "bg-black/[0.08]"}`} />
                  ))}
                </div>
              )}
            </div>

            {/* Contenido */}
            <div className="flex-1 overflow-y-auto px-5 py-5">
              {checking ? <Verifying /> : confirmed && paid ? (
                <PaidScreen verified={!!verify?.verified} sent={!!verify?.wa_sent} token={verify?.tracking_token} code={result?.confirmation_code} name={name}
                  services={services.map((s) => s.name).join(" + ")} when={`${date ? cap(fmtDate(date)) : ""}, ${fmtHour(hourOf(time) ?? 8)}`}
                  pickup={pickup === "home"} address={address} loyalty={result?.loyalty} onClose={close} />
              ) : confirmed ? (
                <div className="space-y-5 py-4">
                  <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", delay: 0.15 }}
                    className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#141210] text-[34px] text-[#D4A017]">✓</motion.div>
                  <div className="rounded-2xl bg-white p-5 ring-1 ring-black/[0.08]">
                    <p className="text-[15px] font-semibold text-[#141210]">{services.map((s) => s.name).join(" + ")}</p>
                    <p className="mt-1 text-[15px] text-neutral-600">{date && cap(fmtDate(date))}, {fmtHour(hourOf(time) ?? 8)}</p>
                    <p className="mt-1 text-[15px] text-neutral-600">{pickup === "home" ? `Recogemos en: ${address}` : PICKUP.shop.note}</p>
                    {result?.confirmation_code && <p className="mt-3 text-[13px] text-neutral-500">Código: <strong className="tabular-nums text-[#141210]">{result.confirmation_code}</strong></p>}
                  </div>
                  <p className="text-[15px] leading-relaxed text-neutral-600">
                    {paid ? "Recibimos tu comprobante. Lo revisamos y te escribimos por WhatsApp para confirmarte. " : "Te escribimos por WhatsApp para confirmarte. "}
                    Allí también te llega el enlace para seguir tu vehículo desde el celular.
                  </p>
                  {result?.loyalty && <LoyaltyCard card={result.loyalty} coming={Math.min(1, result.loyalty.pending)} />}
                  <button onClick={close} className="h-14 w-full rounded-full bg-[#141210] text-[16px] font-semibold text-white hover:bg-[#2a2622]">Listo</button>
                </div>
              ) : (
                <>
                  {/* Tus servicios: siempre a la vista, con basurera para quitar cualquiera en cualquier paso */}
                  {services.length > 0 && (
                    <ul className={`divide-y divide-black/[0.06] rounded-2xl bg-white ring-1 ring-black/[0.08] ${step === 1 ? "" : "mb-5"}`} aria-label="Tus servicios">
                      {services.map((s) => (
                        <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 pl-4 pr-1.5">
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold text-neutral-900">{s.name}</p>
                            <p className="text-[14px] tabular-nums text-neutral-600">{s.priceDisplay}</p>
                          </div>
                          <button type="button" onClick={() => onRemoveService(s.id)} aria-label={`Eliminar ${s.name}`} title="Eliminar"
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#141210]/[0.04] text-neutral-500 transition-colors hover:bg-red-50 hover:text-red-600 active:scale-95 active:bg-red-100 active:text-red-600">
                            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M9 7V4.8A.8.8 0 0 1 9.8 4h4.4a.8.8 0 0 1 .8.8V7M6 7l1 12.2A2 2 0 0 0 9 21h6a2 2 0 0 0 2-1.8L18 7" /></svg>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {step === 1 && (
                    <div className="mt-6 space-y-6 first:mt-0">
                      {services.length === 0 && (
                        <p className="rounded-2xl border border-dashed border-black/15 py-10 text-center text-[16px] text-neutral-500">Aún no has elegido un servicio.</p>
                      )}
                      {services.length > 0 && <SlotPicker key={slotsKey} services={services} date={date} time={time} onPick={(d, t) => { setDate(d); setTime(t); setError(""); }} />}
                    </div>
                  )}

                  {step === 2 && (
                    <div className="space-y-5">
                      <div>
                        <label htmlFor="bk-name" className={label}>Tu nombre</label>
                        <input id="bk-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre y apellido" className={inputOf("bk-name")} {...aria("bk-name")} />
                        <FieldMsg id="bk-name" text={missOf("bk-name")} />
                      </div>
                      <div>
                        <label htmlFor="bk-phone" className={label}>Tu WhatsApp</label>
                        <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="300 123 4567" className={inputOf("bk-phone")} {...aria("bk-phone")} />
                        <FieldMsg id="bk-phone" text={missOf("bk-phone")} />
                      </div>
                      <div>
                        <p className={label}>¿Cómo nos entregas el vehículo?</p>
                        <div className="grid gap-2" role="radiogroup">
                          {Object.entries(PICKUP).map(([k, o]) => (
                            <button key={k} role="radio" aria-checked={pickup === k} onClick={() => setPickup(k)}
                              className={`flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3.5 text-left transition-shadow ${pickup === k ? "ring-2 ring-[#141210]" : "ring-1 ring-black/[0.1] hover:ring-black/30"}`}>
                              <span>
                                <span className="block text-[15px] font-semibold text-neutral-900">{o.title}</span>
                                <span className="block text-[13px] text-neutral-500">{o.note}</span>
                              </span>
                              {k === "home" && <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-1 text-[12px] font-bold text-emerald-700">GRATIS</span>}
                            </button>
                          ))}
                        </div>
                      </div>
                      {pickup === "home" && (
                        <div>
                          <label htmlFor="bk-address" className={label}>¿Dónde lo recogemos?</label>
                          <input id="bk-address" autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Dirección y barrio en Manizales" className={inputOf("bk-address")} {...aria("bk-address")} />
                          <FieldMsg id="bk-address" text={missOf("bk-address")} />
                        </div>
                      )}
                    </div>
                  )}

                  {step === 3 && <PayStep pagos={pagos} deposit={deposit} pct={pct} total={total} file={file} setFile={(f) => { setFile(f); setError(""); }} onTooBig={() => setError("Esa imagen pesa más de 8 MB. Sube una captura de pantalla del pago.")} />}
                </>
              )}
            </div>

            {/* Pie */}
            {!confirmed && !checking && (
              <div className="border-t border-black/[0.08] bg-white px-5 pb-[max(18px,env(safe-area-inset-bottom))] pt-4">
                <div className="mb-3 flex items-baseline justify-between">
                  <span className="text-[15px] text-neutral-600">{step === 3 ? `Hoy pagas (${pct} %)` : "Total"}</span>
                  <span className={`font-heading font-bold tabular-nums tracking-tight text-[#141210] ${quote && total > 0 && step < 3 ? "text-[20px]" : "text-[26px]"}`}>{step === 3 ? money(deposit) : totalText}</span>
                </div>
                {payReady && step < 3 && total > 0 && (
                  <p className="-mt-2 mb-3 text-right text-[13px] text-neutral-500">Separas con {money(deposit)} · recogida y entrega gratis</p>
                )}
                {quote && step < 3 && (
                  <p className="-mt-2 mb-3 text-right text-[13px] text-neutral-500">{total > 0 ? "Lo que va a cotización te lo confirmamos antes de empezar" : "Reservas sin pagar nada. Te confirmamos el precio antes de empezar"}</p>
                )}
                {step === 3 && total > deposit && (
                  <div className="-mt-1 mb-3 flex items-baseline justify-between rounded-xl bg-[#F7F5F0] px-3 py-2">
                    <span className="text-[14px] text-neutral-600">Al recibir tu vehículo pagas</span>
                    <span className="text-[16px] font-bold tabular-nums text-[#141210]">{money(total - deposit)}</span>
                  </div>
                )}
                {step === lastStep && (
                  <p className="mb-3 text-center text-[12px] leading-snug text-neutral-500">Al reservar aceptas el tratamiento de tus datos para gestionar tu cita, según nuestra <a href="/privacidad" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">política de privacidad</a>.</p>
                )}
                {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-[14px] font-medium text-red-700">{error}</p>}
                <div className="flex gap-3">
                  {step >= 2 && (
                    <button onClick={() => { setStep(step - 1); setError(""); }} className="h-14 rounded-full border border-black/15 px-6 text-[16px] font-semibold text-neutral-800 hover:border-black/40">Atrás</button>
                  )}
                  <button onClick={next} disabled={loading || !services.length}
                    className={`h-14 flex-1 rounded-full text-[16px] font-bold transition-opacity disabled:opacity-30 ${step === lastStep ? "bg-[#D4A017] text-black hover:bg-[#E3B12A]" : "bg-[#141210] text-white hover:bg-[#2a2622]"}`}>
                    {loading ? (step === 3 ? "Enviando…" : "Un momento…") : step === 1 ? "Continuar" : step === 2 ? (payReady || (total > 0 && !pagos) ? "Continuar al pago" : "Reservar") : "Enviar y reservar"}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
    </MotionConfig>
  );
}

// ─── Selector de día y hora con cupos reales ───────────────────────
function SlotPicker({ services, date, time, onPick }) {
  const hours = sumHours(services);
  const [state, setState] = useState({ loading: true, days: [], cfg: null, error: false });
  const [again, setAgain] = useState(0);
  const strip = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const readEdges = () => {
    const el = strip.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };
  const slide = (dir) => strip.current?.scrollBy({ left: dir * (strip.current.clientWidth - 72), behavior: "smooth" });

  useEffect(() => {
    let alive = true;
    setState((p) => ({ ...p, loading: true, error: false }));
    askAgain(slotsPath(hours))
      .then((j) => { if (alive) setState({ loading: false, days: j.days || [], cfg: parseAgenda({ bays: j.bays, open: j.open }), error: false }); })
      .catch(() => alive && setState({ loading: false, days: [], cfg: null, error: true }));
    return () => { alive = false; };
  }, [hours, again]);

  const days = state.days.filter((d) => d.slots.some((s) => s.free > 0));
  const current = days.find((d) => d.date === date) || null;
  // Sin día, o el que tenía ya no sirve para lo que eligió: el primero libre. Y si la hora ya no cabe, se quita.
  useEffect(() => {
    if (state.loading || !days.length) return;
    if (!current) onPick(days[0].date, "");
    else if (time && !current.slots.some((s) => s.time === time && s.free > 0)) onPick(date, "");
  }, [state]); // eslint-disable-line

  if (state.loading) return <p className="py-6 text-center text-[15px] text-neutral-500">Buscando cupos…</p>;
  if (state.error || !days.length) {
    const wa = `https://wa.me/${BUSINESS_WA}?text=${encodeURIComponent(`Hola Esteticar, quiero reservar: ${services.map((s) => s.name).join(" + ")}`)}`;
    return (
      <div className="rounded-2xl bg-white px-4 py-5 text-center ring-1 ring-black/[0.08]">
        <p className="text-[16px] font-semibold text-[#141210]">{state.error ? "No cargaron los cupos" : "No hay cupos en estos días"}</p>
        <p className="mt-1 text-[15px] leading-relaxed text-neutral-600">{state.error ? "Revisa tu conexión e intenta de nuevo." : "Escríbenos y te buscamos un espacio."}</p>
        <div className="mt-4 flex flex-col gap-2">
          <button type="button" onClick={() => setAgain((n) => n + 1)} className="h-12 rounded-full bg-[#141210] text-[15px] font-bold text-white">Intentar de nuevo</button>
          <a href={wa} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center rounded-full text-[15px] font-semibold text-[#141210] ring-1 ring-black/15">Escribir por WhatsApp</a>
        </div>
      </div>
    );
  }
  const delivery = date && time && state.cfg ? estimateDelivery(state.cfg, date, time, hours) : null;

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[14px] font-semibold text-neutral-800">Día</p>
          <div className="hidden gap-1.5 [@media(pointer:fine)]:flex">
            {[[-1, "Días anteriores", "M15 18l-6-6 6-6"], [1, "Más días", "M9 18l6-6-6-6"]].map(([dir, lbl, d]) => (
              <button key={dir} type="button" onClick={() => slide(dir)} aria-label={lbl} disabled={dir < 0 ? edges.start : edges.end}
                className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#141210] ring-1 ring-black/[0.12] transition-opacity hover:ring-black/40 disabled:opacity-30">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
              </button>
            ))}
          </div>
        </div>
        <div ref={strip} onScroll={readEdges}
          className="-mx-5 flex snap-x scroll-px-5 gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {days.map((d) => {
            const sel = d.date === date;
            const [wd, num, mon] = fmtDate(d.date).split(" ");
            return (
              <button key={d.date} onClick={() => onPick(d.date, "")} aria-pressed={sel}
                className={`flex h-[76px] w-[64px] shrink-0 snap-start flex-col items-center justify-center rounded-2xl transition-colors ${sel ? "bg-[#141210] text-white" : "bg-white text-[#141210] ring-1 ring-black/[0.1] hover:ring-black/30"}`}>
                <span className={`text-[12px] capitalize ${sel ? "text-white/70" : "text-neutral-500"}`}>{wd}</span>
                <span className="font-heading text-[22px] font-bold leading-tight tabular-nums">{num}</span>
                <span className={`text-[11px] ${sel ? "text-white/70" : "text-neutral-500"}`}>{mon}</span>
              </button>
            );
          })}
        </div>
      </div>

      {current && (
        <div>
          <p className="mb-2 text-[14px] font-semibold text-neutral-800">Hora de llegada</p>
          <div className="grid grid-cols-3 gap-2">
            {current.slots.map((s) => {
              const sel = s.time === time;
              const off = s.free <= 0;
              return (
                <button key={s.time} disabled={off} onClick={() => onPick(current.date, s.time)} aria-pressed={sel}
                  className={`flex h-14 flex-col items-center justify-center rounded-xl text-[15px] font-semibold tabular-nums transition-colors ${sel ? "bg-[#141210] text-white" : off ? "bg-neutral-100 text-neutral-400 line-through" : "bg-white text-[#141210] ring-1 ring-black/[0.1] hover:ring-black/30"}`}>
                  {fmtHour(hourOf(s.time))}
                  {!off && s.free === 1 && <span className={`text-[11px] font-medium ${sel ? "text-[#D4A017]" : "text-[#9A7009]"}`}>Último cupo</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {delivery && (
        <p className="rounded-xl bg-white px-4 py-3 text-[15px] text-neutral-700 ring-1 ring-black/[0.08]">
          Te lo entregamos aprox. <strong className="text-[#141210]">{delivery.date === date ? "ese mismo día" : fmtDate(delivery.date)}, {fmtHour(hourOf(delivery.time))}</strong>.
        </p>
      )}
    </div>
  );
}

// ─── Paso de pago: datos de la cuenta y comprobante ────────────────
// ─── Verificando el pago (mientras el servidor lee el comprobante) ───────────
const CHECK_STEPS = ["Recibimos tu comprobante", "Leyendo el comprobante", "Revisando el monto y la cuenta", "Confirmando tu reserva"];
function Verifying() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => Math.min(x + 1, CHECK_STEPS.length - 1)), 800);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex flex-col items-center py-6 text-center" role="status" aria-live="polite">
      <div className="relative h-28 w-28">
        <motion.span className="absolute inset-0 rounded-full border-[3px] border-[#D4A017]/20" />
        <motion.span className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-[#D4A017]"
          animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.1, ease: "linear" }} />
        <span className="absolute inset-0 flex items-center justify-center">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#141210" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3 4 6v6c0 4.4 3.4 8.3 8 9 4.6-.7 8-4.6 8-9V6l-8-3Z" /><path d="m8.5 12 2.5 2.5 4.5-5" />
          </svg>
        </span>
      </div>
      <p className="mt-6 max-w-[290px] font-heading text-[20px] font-bold leading-snug text-[#141210]">
        Cuidamos tu vehículo y tu dinero como si fueran nuestros
      </p>
      <ol className="mt-7 w-full max-w-[300px] space-y-3 text-left">
        {CHECK_STEPS.map((t, k) => (
          <motion.li key={t} initial={{ opacity: 0, y: 6 }} animate={{ opacity: k <= i ? 1 : 0.35, y: 0 }} transition={{ delay: k * 0.08 }}
            className="flex items-center gap-3 text-[15px]">
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold transition-colors ${k < i ? "bg-[#1FAF55] text-white" : k === i ? "bg-[#141210] text-[#D4A017]" : "bg-black/[0.07] text-neutral-400"}`}>
              {k < i ? "✓" : k + 1}
            </span>
            <span className={k <= i ? "font-medium text-[#141210]" : "text-neutral-500"}>{t}</span>
          </motion.li>
        ))}
      </ol>
      <p className="mt-8 text-[13px] text-neutral-500">No cierres esta ventana. Tarda unos segundos.</p>
    </div>
  );
}

// ─── Resultado del pago ────────────────────────────────────────────────────
const BUSINESS_WA = "573156071041";
const SHOP = "Carrera 27 #48-26, Manizales";
function PaidScreen({ verified, sent, token, code, name, services, when, pickup, address, loyalty, onClose }) {
  const first = String(name || "").trim().split(/\s+/)[0];
  const msg = verified
    ? `Hola Esteticar, soy ${first}. Acabo de reservar por la página y mi pago quedó verificado.\n\nReserva: ${code}\nServicio: ${services}\nFecha: ${when}\n${pickup ? `Recogida en: ${address}` : "Llevo el vehículo al taller"}`
    : `Hola Esteticar, soy ${first}. Acabo de reservar por la página y envié el comprobante del anticipo.\n\nReserva: ${code}\nServicio: ${services}\nFecha: ${when}`;
  const wa = `https://wa.me/${BUSINESS_WA}?text=${encodeURIComponent(msg)}`;
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Esteticar " + SHOP)}`;
  return (
    <div className="space-y-5 py-2">
      <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16 }}
        className={`mx-auto flex h-24 w-24 items-center justify-center rounded-full ${verified ? "bg-[#1FAF55]" : "bg-[#141210]"}`}>
        <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke={verified ? "#fff" : "#D4A017"} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {verified ? <motion.path d="m5 12.5 4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.25, duration: 0.45 }} /> : <><path d="M12 7v5l3 2" /><circle cx="12" cy="12" r="9" /></>}
        </svg>
      </motion.div>
      <p className="text-center text-[16px] leading-relaxed text-neutral-700">
        {verified
          ? <>Tu reserva quedó <strong className="text-[#141210]">confirmada</strong>. {sent ? "Te enviamos la confirmación por WhatsApp." : "Toca el botón verde para recibirla por WhatsApp."}</>
          : <>Recibimos tu comprobante. Lo confirmamos en pocos minutos y te avisamos por WhatsApp.</>}
      </p>

      <div className="rounded-2xl bg-white p-5 ring-1 ring-black/[0.08]">
        <p className="text-[13px] font-semibold text-[#9A7009]">Reserva {code}</p>
        <p className="mt-1 text-[16px] font-semibold text-[#141210]">{services}</p>
        <p className="mt-0.5 text-[15px] text-neutral-600">{when}</p>
        <div className="mt-4 border-t border-black/[0.07] pt-4">
          {pickup ? (
            <>
              <p className="text-[14px] font-semibold text-[#141210]">Pasamos por tu vehículo</p>
              <p className="mt-0.5 text-[15px] text-neutral-600">{address}</p>
              <p className="mt-1 text-[13px] text-neutral-500">Recogida y entrega gratis. Te escribimos antes de llegar.</p>
            </>
          ) : (
            <>
              <p className="text-[14px] font-semibold text-[#141210]">Te esperamos en el taller</p>
              <p className="mt-0.5 text-[15px] text-neutral-600">{SHOP}</p>
              <a href={maps} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-[#141210]/[0.06] px-4 text-[14px] font-semibold text-[#141210] hover:bg-[#141210]/[0.1]">Cómo llegar</a>
            </>
          )}
        </div>
      </div>

      <a href={wa} target="_blank" rel="noopener noreferrer"
        className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#1FAF55] text-[16px] font-bold text-white hover:bg-[#1a9c4b]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.5 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.3.5-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3Z" /></svg>
        Recibir mi confirmación por WhatsApp
      </a>
      {loyalty && <LoyaltyCard card={loyalty} name={first} coming={Math.min(1, loyalty.pending)} />}
      {token && <a href={`/mi-carro/${token}`} className="block text-center text-[15px] font-semibold text-[#141210] underline underline-offset-4">Seguir mi vehículo</a>}
      <button onClick={onClose} className="h-12 w-full rounded-full text-[15px] font-semibold text-neutral-600 hover:bg-black/[0.04]">Cerrar</button>
    </div>
  );
}

function PayStep({ pagos, deposit, pct, total, file, setFile, onTooBig }) {
  const [copied, setCopied] = useState("");
  const copy = (k, v) => { navigator.clipboard?.writeText(v).then(() => { setCopied(k); setTimeout(() => setCopied(""), 1500); }); };
  const rows = [
    { k: "monto", label: `Monto a transferir (${pct} %)`, value: "$" + deposit.toLocaleString("es-CO"), copyValue: String(deposit) },
    pagos?.nequi && { k: "nequi", label: "Nequi", value: pagos.nequi },
    pagos?.breb && { k: "breb", label: "Llave Bre-B", value: pagos.breb },
    pagos?.bancolombia && { k: "bancolombia", label: "Bancolombia · cuenta de ahorros", value: pagos.bancolombia },
  ].filter(Boolean);
  const preview = file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-[14px] leading-relaxed text-emerald-900">
        Transfiere el <strong>{pct}&nbsp;%</strong> ({"$" + deposit.toLocaleString("es-CO")} de {"$" + total.toLocaleString("es-CO")}) y adjunta la foto del comprobante: con eso queda tu reserva.{total > deposit ? <> El resto, <strong>{"$" + (total - deposit).toLocaleString("es-CO")}</strong>, lo pagas al recibir tu vehículo. Si prefieres, puedes transferir el total.</> : null}
      </div>
      <ol className="space-y-1.5 text-[14px] text-neutral-700">
        <li><strong className="text-[#141210]">1.</strong> Copia el monto y la cuenta.</li>
        <li><strong className="text-[#141210]">2.</strong> Transfiere desde tu app: Nequi, Bre-B o Bancolombia.</li>
        <li><strong className="text-[#141210]">3.</strong> Toma captura y adjúntala aquí abajo.</li>
      </ol>
      <div className="divide-y divide-black/[0.06] rounded-2xl bg-white ring-1 ring-black/[0.08]">
        {rows.map((r) => (
          <div key={r.k} className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[13px] text-neutral-500">{r.label}</p>
              <p className="truncate text-[17px] font-semibold tabular-nums text-[#141210]">{r.value}</p>
            </div>
            <button onClick={() => copy(r.k, r.copyValue || r.value)}
              className="h-10 shrink-0 rounded-full border border-black/15 px-4 text-[14px] font-semibold text-neutral-800 hover:border-black/40">
              {copied === r.k ? "Copiado" : "Copiar"}
            </button>
          </div>
        ))}
        {pagos?.holder && <p className="px-4 py-3 text-[14px] text-neutral-600">A nombre de <strong className="text-neutral-800">{pagos.holder}</strong></p>}
      </div>

      <div>
        <p className="mb-2 text-[14px] font-semibold text-neutral-800">Foto del comprobante</p>
        <label className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors ${file ? "border-[#141210] bg-white" : "border-black/15 bg-white hover:border-black/40"}`}>
          {preview && <img src={preview} alt="Comprobante seleccionado" className="max-h-40 rounded-lg object-contain" />}
          <span className="text-[15px] font-semibold text-[#141210]">{file ? "Cambiar archivo" : "Subir foto o captura"}</span>
          <span className="text-[13px] text-neutral-500">{file ? file.name : "JPG, PNG o PDF, máximo 8 MB"}</span>
          <input type="file" accept="image/*,application/pdf" className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size <= 8 * 1024 * 1024) setFile(f); else onTooBig(); }} />
        </label>
      </div>
      <p className="text-[13px] leading-relaxed text-neutral-500">
        Revisamos el pago y te escribimos por WhatsApp para confirmar el día.
      </p>
    </div>
  );
}
