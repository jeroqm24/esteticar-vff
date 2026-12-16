import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PICKUP_OPTIONS } from "../lib/constants";
import { db } from "../lib/storage";
import { supabase } from "../lib/supabase";
import PaymentLogos from "./v2/PaymentLogos";
import { track, getAttribution, channelOf } from "../lib/track";
import { hoursFromText, estimateDelivery, parseAgenda, fmtDate, fmtHour, hourOf } from "../lib/agenda";

export default function BookingPanel({ isOpen, onClose, services, onRemoveService, vehicleType, onOpenChat }) {
  const [step, setStep] = useState(1);
  const [pickup, setPickup] = useState(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [address, setAddress] = useState("");
  const [placa, setPlaca] = useState("");
  const [pagos, setPagos] = useState(null);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!isOpen || pagos) return;
    fetch("/api/appointments?action=payment-info").then((r) => (r.ok ? r.json() : null)).then((j) => setPagos(j || {})).catch(() => setPagos({}));
  }, [isOpen, pagos]);

  const totalServices = services.reduce((sum, s) => sum + s.price, 0);
  // Reservando por la web la recogida y la entrega son gratis
  const total = totalServices;
  const needsAddress = pickup && pickup.id !== "traer-recoger";
  const payReady = !!(pagos && (pagos.nequi || pagos.breb));
  const pct = pagos?.deposit_pct || 50;
  const deposit = Math.round((totalServices * pct) / 100);
  const lastStep = payReady && deposit > 0 ? 5 : 4;

  const canProceed = () => {
    if (step === 1) return services.length > 0;
    if (step === 2) return pickup !== null;
    if (step === 3) return date && time;
    if (step === 4) return name.trim().length > 1 && phone.replace(/\D/g, "").length >= 7 && (!needsAddress || address.trim().length > 5);
    if (step === 5) return !!file;
    return true;
  };

  const handleConfirm = async () => {
    setLoading(true);
    setError("");
    const a = getAttribution();
    const attribution = {
      ref: a.ref, utm_source: a.utm_source, utm_medium: a.utm_medium, utm_campaign: a.utm_campaign,
      utm_content: a.utm_content, utm_term: a.utm_term, fbclid: a.fbclid, gclid: a.gclid,
      referrer: a.referrer, landing: a.landing, first_seen: a.first_seen, last_touch: a.last_touch,
    };
    attribution.channel = channelOf(attribution);
    const serviceNames = services.map((s) => s.name).join(" + ");
    try {
      let receipt_path = null;
      if (file && lastStep === 5) {
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
        const r = await fetch("/api/appointments?action=receipt-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ext }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "upload");
        const up = await supabase.storage.from("comprobantes").uploadToSignedUrl(j.path, j.token, file, { contentType: file.type || undefined });
        if (up.error) throw new Error("upload");
        receipt_path = j.path;
      }
      const res = await db.appointments.book({
        service_ids: services.map((s) => s.id),
        receipt_path, address: needsAddress ? address.trim() : "", placa: placa.trim(),
        service: serviceNames,
        vehicle_type: vehicleType === "truck" ? "Camioneta" : vehicleType === "moto" ? "Moto" : "Carro",
        date, time,
        price_display: "$" + totalServices.toLocaleString("es-CO"),
        traslado: pickup?.label || "sin traslado",
        client_name: name.trim(),
        client_phone: phone.trim(),
        attribution,
      });
      setResult(res || {});
      track("Schedule", { value: total, content_name: serviceNames, num_items: services.length }, { phone, name });
      setConfirmed(true);
    } catch (e) {
      setError(/ocupar/.test(e?.message || "") ? e.message : "No pudimos guardar tu reserva. Intenta de nuevo o escríbenos por WhatsApp.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => { setError(""); setStep(1); setPickup(null); setDate(""); setTime(""); setName(""); setPhone(""); setConfirmed(false); setAddress(""); setPlaca(""); setFile(null); setResult(null); };

  const STEPS = ["Servicios", "Entrega", "Fecha", "Datos", "Pago"].slice(0, lastStep);

  const inputCls = "w-full h-14 px-4 rounded-xl border border-black/[0.12] bg-white text-[16px] text-neutral-900 outline-none transition-colors focus:border-neutral-900 placeholder:text-neutral-400";
  const labelCls = "block mb-2 text-[14px] font-semibold text-neutral-800";

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose} className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm" />

          <motion.div initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            role="dialog" aria-modal="true" aria-label="Reservar cita"
            className="fixed top-0 right-0 bottom-0 z-[70] flex w-full max-w-md flex-col bg-[#F7F5F0] font-body shadow-[-20px_0_60px_rgba(0,0,0,0.12)]"
          >
            {/* Encabezado */}
            <div className="border-b border-black/[0.08] bg-white px-6 pb-5 pt-6">
              <div className="mb-5 flex items-start justify-between">
                <div>
                  <p className="text-[13px] font-semibold text-[#9A7009]">
                    {confirmed ? "Reserva enviada" : `Paso ${step} de ${lastStep}`}
                  </p>
                  <h3 className="mt-1 font-heading text-[26px] font-bold leading-tight tracking-[-0.01em] text-[#141210]">
                    {confirmed ? "Listo. Te esperamos." : ["Tus servicios", "¿Cómo nos entregas el vehículo?", "Elige día y hora", "Tus datos", "Separa tu cupo"][step - 1]}
                  </h3>
                </div>
                <button onClick={() => { reset(); onClose(); }} aria-label="Cerrar"
                  className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[22px] text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">✕</button>
              </div>
              {!confirmed && (
                <div className="flex gap-1.5" aria-hidden="true">
                  {STEPS.map((_, i) => (
                    <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i < step ? "bg-[#141210]" : "bg-black/[0.08]"}`} />
                  ))}
                </div>
              )}
            </div>

            {/* Contenido */}
            <div className="flex-1 overflow-y-auto px-6 py-6">
              {confirmed ? (
                <div className="space-y-5 py-6 text-center">
                  <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", delay: 0.15 }}
                    className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#141210] text-[34px] text-[#D4A017]">✓</motion.div>
                  <p className="text-[17px] leading-relaxed text-neutral-600">
                    {file
                      ? "Recibimos tu reserva y tu comprobante. Lo revisamos y te confirmamos por WhatsApp el día y la hora."
                      : "Registramos tu cita. Te escribimos por WhatsApp para confirmar los detalles."}
                  </p>
                  {result?.confirmation_code && (
                    <p className="text-[14px] text-neutral-500">Código de reserva: <strong className="font-semibold tabular-nums text-[#141210]">{result.confirmation_code}</strong></p>
                  )}
                  <button
                    onClick={() => { reset(); onClose(); if (onOpenChat) onOpenChat(); }}
                    className="flex h-14 w-full items-center justify-center rounded-full bg-[#25D366] text-[16px] font-semibold text-white hover:brightness-95">
                    Confirmar por WhatsApp
                  </button>
                  <button onClick={() => { reset(); onClose(); }}
                    className="h-12 w-full rounded-full text-[15px] font-semibold text-neutral-600 hover:bg-neutral-100">
                    Cerrar
                  </button>
                </div>
              ) : (
                <>
                  {step === 1 && (
                    <div className="space-y-3">
                      {services.length === 0 ? (
                        <p className="rounded-2xl border border-dashed border-black/15 py-12 text-center text-[16px] text-neutral-500">Aún no has agregado servicios.</p>
                      ) : (
                        services.map((s) => (
                          <div key={s.id} className="flex items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-white p-4">
                            <div className="min-w-0">
                              <p className="text-[16px] font-semibold leading-snug text-neutral-900">{s.name}</p>
                              <p className="mt-1 text-[15px] font-semibold text-neutral-600">{s.priceDisplay}</p>
                            </div>
                            <button onClick={() => onRemoveService(s.id)} aria-label={`Quitar ${s.name}`}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-neutral-400 hover:bg-red-50 hover:text-red-500">✕</button>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {step === 2 && (
                    <div className="space-y-3" role="radiogroup" aria-label="Entrega del vehículo">
                      <p className="rounded-xl bg-[#141210] px-4 py-3 text-[14px] font-medium text-white">
                        Reservando por la web, <span className="text-[#D4A017]">la recogida y la entrega son gratis</span>.
                      </p>
                      {PICKUP_OPTIONS.map((opt) => {
                        const active = pickup?.id === opt.id;
                        return (
                          <button key={opt.id} onClick={() => setPickup(opt)} role="radio" aria-checked={active}
                            className={`w-full rounded-2xl border-2 p-5 text-left transition-colors ${active ? "border-neutral-950 bg-white" : "border-transparent bg-white ring-1 ring-black/[0.08] hover:ring-black/20"}`}>
                            <div className="flex items-start justify-between gap-3">
                              <span className="text-[16px] font-semibold text-neutral-900">{opt.label}</span>
                              <span className="shrink-0 text-right text-[15px] font-bold text-emerald-700">
                                Gratis
                                {opt.price > 0 && <span className="block text-[12px] font-medium text-neutral-400 line-through">{opt.priceDisplay}</span>}
                              </span>
                            </div>
                            <p className="mt-1.5 text-[14px] leading-relaxed text-neutral-600">{opt.description}</p>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {step === 3 && (
                    <SlotPicker services={services} date={date} time={time}
                      onPick={(d, t) => { setDate(d); setTime(t); }} />
                  )}

                  {step === 4 && (
                    <div className="space-y-5">
                      <div>
                        <label htmlFor="bk-name" className={labelCls}>Nombre</label>
                        <input id="bk-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" className={inputCls} />
                      </div>
                      <div>
                        <label htmlFor="bk-phone" className={labelCls}>Celular (WhatsApp)</label>
                        <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="300 123 4567" className={inputCls} />
                      </div>
                      {needsAddress && (
                        <div>
                          <label htmlFor="bk-address" className={labelCls}>Dirección para {pickup.id === "recoger-entregar" ? "recoger y entregar" : "entregar"}</label>
                          <input id="bk-address" type="text" autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle, número, barrio" className={inputCls} />
                        </div>
                      )}
                      <div>
                        <label htmlFor="bk-placa" className={labelCls}>Placa <span className="font-normal text-neutral-500">(opcional)</span></label>
                        <input id="bk-placa" type="text" autoCapitalize="characters" maxLength={7} value={placa} onChange={(e) => setPlaca(e.target.value.toUpperCase())} placeholder="ABC123" className={inputCls} />
                      </div>
                    </div>
                  )}

                  {step === 5 && (
                    <PayStep pagos={pagos} deposit={deposit} pct={pct} total={total} file={file} setFile={setFile} />
                  )}
                </>
              )}
            </div>

            {/* Pie fijo con total y botones */}
            {!confirmed && (
              <div className="border-t border-black/[0.08] bg-white px-6 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
                <div className="mb-4 flex items-baseline justify-between">
                  <span className="text-[15px] font-medium text-neutral-600">{step === 5 ? `Anticipo (${pct}%)` : "Total estimado"}</span>
                  <span className="font-heading text-[28px] font-bold tabular-nums tracking-tight text-[#141210]">${(step === 5 ? deposit : total).toLocaleString("es-CO")}</span>
                </div>
                {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-[14px] font-medium text-red-700">{error}</p>}
                <p className="mb-3 text-[13px] text-neutral-500">{step === 5 ? `El resto ($${(total - deposit).toLocaleString("es-CO")}) lo pagas al recibir tu vehículo.` : "Recogida y entrega gratis reservando aquí."}</p>
                {step < 5 && <PaymentLogos size="sm" className="mb-4" />}
                <div className="flex gap-3">
                  {step > 1 && (
                    <button onClick={() => setStep(step - 1)}
                      className="h-14 rounded-full border border-black/15 px-6 text-[16px] font-semibold text-neutral-800 hover:border-black/40">Atrás</button>
                  )}
                  {step < lastStep ? (
                    <button onClick={() => canProceed() && setStep(step + 1)} disabled={!canProceed()}
                      className="h-14 flex-1 rounded-full bg-[#141210] text-[16px] font-semibold text-white transition-opacity hover:bg-[#2a2622] disabled:opacity-30">Continuar</button>
                  ) : (
                    <button onClick={handleConfirm} disabled={!canProceed() || loading}
                      className="h-14 flex-1 rounded-full bg-[#D4A017] text-[16px] font-bold text-black transition-opacity hover:bg-[#E3B12A] disabled:opacity-30">
                      {loading ? "Enviando…" : lastStep === 5 ? "Enviar comprobante" : "Confirmar reserva"}</button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ─── Selector de día y hora con cupos reales ───────────────────────
function SlotPicker({ services, date, time, onPick }) {
  const hours = Math.max(1, services.reduce((sum, s) => sum + (hoursFromText(s.time) || 3), 0));
  const [state, setState] = useState({ loading: true, days: [], cfg: null, error: false });

  useEffect(() => {
    let alive = true;
    setState((p) => ({ ...p, loading: true, error: false }));
    fetch(`/api/appointments?action=availability&days=14&hours=${hours}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => { if (alive) setState({ loading: false, days: j.days || [], cfg: parseAgenda({ bays: j.bays, open: j.open }), error: false }); })
      .catch(() => alive && setState({ loading: false, days: [], cfg: null, error: true }));
    return () => { alive = false; };
  }, [hours]);

  const days = state.days.filter((d) => d.slots.some((s) => s.free > 0));
  const current = days.find((d) => d.date === date) || null;
  useEffect(() => { if (!date && days[0]) onPick(days[0].date, ""); }, [days.length]); // eslint-disable-line

  if (state.loading) return <p className="py-6 text-center text-[15px] text-neutral-500">Buscando cupos…</p>;
  if (state.error || !days.length) {
    return (
      <p className="rounded-xl bg-white px-4 py-4 text-[15px] leading-relaxed text-neutral-700 ring-1 ring-black/[0.08]">
        No pudimos cargar los cupos en este momento. Escríbenos por WhatsApp y te agendamos de una.
      </p>
    );
  }
  const delivery = date && time && state.cfg ? estimateDelivery(state.cfg, date, time, hours) : null;

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-[14px] font-semibold text-neutral-800">Día</p>
        <div className="-mx-6 flex snap-x gap-2 overflow-x-auto px-6 pb-1">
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
function PayStep({ pagos, deposit, pct, total, file, setFile }) {
  const [copied, setCopied] = useState("");
  const copy = (k, v) => { navigator.clipboard?.writeText(v).then(() => { setCopied(k); setTimeout(() => setCopied(""), 1500); }); };
  const rows = [
    pagos?.nequi && { k: "nequi", label: "Nequi", value: pagos.nequi },
    pagos?.breb && { k: "breb", label: "Llave Bre-B", value: pagos.breb },
  ].filter(Boolean);
  const preview = file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  return (
    <div className="space-y-5">
      <p className="text-[15px] leading-relaxed text-neutral-700">
        Para separar tu cupo transfiere el <strong>{pct}%</strong> del servicio: <strong className="tabular-nums text-[#141210]">${deposit.toLocaleString("es-CO")}</strong> de ${total.toLocaleString("es-CO")}.
      </p>
      <div className="divide-y divide-black/[0.06] rounded-2xl bg-white ring-1 ring-black/[0.08]">
        {rows.map((r) => (
          <div key={r.k} className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[13px] text-neutral-500">{r.label}</p>
              <p className="truncate text-[17px] font-semibold tabular-nums text-[#141210]">{r.value}</p>
            </div>
            <button onClick={() => copy(r.k, r.value)}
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
            onChange={(e) => { const f = e.target.files?.[0]; if (f && f.size <= 8 * 1024 * 1024) setFile(f); }} />
        </label>
      </div>
      <p className="text-[13px] leading-relaxed text-neutral-500">
        Revisamos el pago y te escribimos por WhatsApp para confirmar el día.
      </p>
    </div>
  );
}
