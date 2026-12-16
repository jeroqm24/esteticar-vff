import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PICKUP_OPTIONS } from "../lib/constants";
import { db } from "../lib/storage";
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

  const totalServices = services.reduce((sum, s) => sum + s.price, 0);
  const totalPickup = pickup?.price || 0;
  const total = totalServices + totalPickup;

  const canProceed = () => {
    if (step === 1) return services.length > 0;
    if (step === 2) return pickup !== null;
    if (step === 3) return date && time;
    if (step === 4) return name && phone;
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
      await db.appointments.book({
        service: serviceNames,
        vehicle_type: vehicleType === "truck" ? "Camioneta" : vehicleType === "moto" ? "Moto" : "Carro",
        date, time,
        price_display: "$" + totalServices.toLocaleString("es-CO"),
        traslado: pickup?.label || "sin traslado",
        client_name: name.trim(),
        client_phone: phone.trim(),
        attribution,
      });
      track("Schedule", { value: total, content_name: serviceNames, num_items: services.length }, { phone, name });
      setConfirmed(true);
    } catch {
      setError("No pudimos guardar tu reserva. Intenta de nuevo o escríbenos por WhatsApp.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => { setError(""); setStep(1); setPickup(null); setDate(""); setTime(""); setName(""); setPhone(""); setConfirmed(false); };

  const STEPS = ["Servicios", "Entrega", "Fecha", "Datos"];

  const inputCls = "w-full h-14 px-4 rounded-xl border border-black/[0.12] bg-white text-[16px] text-neutral-900 outline-none transition-colors focus:border-neutral-900 placeholder:text-neutral-400";
  const labelCls = "block mb-2 text-[14px] font-semibold text-neutral-800";
  const today = new Date().toISOString().slice(0, 10);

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
                    {confirmed ? "Reserva enviada" : `Paso ${step} de 4`}
                  </p>
                  <h3 className="mt-1 font-heading text-[26px] font-bold leading-tight tracking-[-0.01em] text-[#141210]">
                    {confirmed ? "Listo. Te esperamos." : ["Tus servicios", "¿Cómo nos entregas el vehículo?", "Elige día y hora", "Tus datos"][step - 1]}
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
                    Registramos tu cita. Te escribimos por WhatsApp para confirmar los detalles.
                  </p>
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
                      {PICKUP_OPTIONS.map((opt) => {
                        const active = pickup?.id === opt.id;
                        return (
                          <button key={opt.id} onClick={() => setPickup(opt)} role="radio" aria-checked={active}
                            className={`w-full rounded-2xl border-2 p-5 text-left transition-colors ${active ? "border-neutral-950 bg-white" : "border-transparent bg-white ring-1 ring-black/[0.08] hover:ring-black/20"}`}>
                            <div className="flex items-start justify-between gap-3">
                              <span className="text-[16px] font-semibold text-neutral-900">{opt.label}</span>
                              <span className={`shrink-0 text-[15px] font-bold ${opt.price === 0 ? "text-emerald-700" : "text-neutral-900"}`}>
                                {opt.price === 0 ? "Gratis" : opt.priceDisplay}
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
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Pie fijo con total y botones */}
            {!confirmed && (
              <div className="border-t border-black/[0.08] bg-white px-6 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
                <div className="mb-4 flex items-baseline justify-between">
                  <span className="text-[15px] font-medium text-neutral-600">Total estimado</span>
                  <span className="font-heading text-[28px] font-bold tabular-nums tracking-tight text-[#141210]">${total.toLocaleString("es-CO")}</span>
                </div>
                {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-[14px] font-medium text-red-700">{error}</p>}
                <p className="mb-3 text-[13px] text-neutral-500">Puedes pagar con Nequi, Daviplata, Bre-B, tarjeta o efectivo.</p>
                <div className="flex gap-3">
                  {step > 1 && (
                    <button onClick={() => setStep(step - 1)}
                      className="h-14 rounded-full border border-black/15 px-6 text-[16px] font-semibold text-neutral-800 hover:border-black/40">Atrás</button>
                  )}
                  {step < 4 ? (
                    <button onClick={() => canProceed() && setStep(step + 1)} disabled={!canProceed()}
                      className="h-14 flex-1 rounded-full bg-[#141210] text-[16px] font-semibold text-white transition-opacity hover:bg-[#2a2622] disabled:opacity-30">Continuar</button>
                  ) : (
                    <button onClick={handleConfirm} disabled={!canProceed() || loading}
                      className="h-14 flex-1 rounded-full bg-[#D4A017] text-[16px] font-bold text-black transition-opacity hover:bg-[#E3B12A] disabled:opacity-30">
                      {loading ? "Enviando…" : "Confirmar reserva"}</button>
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
