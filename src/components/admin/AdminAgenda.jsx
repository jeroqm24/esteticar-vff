import React, { useEffect, useMemo, useState } from "react";
import { db } from "../../lib/storage";
import { adminHeaders } from "../../lib/adminFetch";
import { SERVICES, OFFER } from "../../lib/constants";
import {
  parseAgenda, buildCells, occupancy, estimateDelivery, serviceHours, addDays, weekday,
  nowBogota, fmtDate, fmtHour, hourOf, STAGES, toISODate, apptHour, spanishDate,
} from "../../lib/agenda";

// Agenda simple: cada carro con su entrada y su entrega, puestos libres por hora,
// estado del trabajo y enlace "Ver mi carro" para el cliente.

const SITE = "https://www.esteticarmanizales.com";
const STAGE_STYLE = {
  agendado: "bg-neutral-100 text-neutral-700",
  recibido: "bg-sky-50 text-sky-800",
  en_proceso: "bg-amber-50 text-amber-800",
  listo: "bg-emerald-50 text-emerald-800",
  entregado: "bg-neutral-200 text-neutral-500",
};
const stageLabel = (s) => (STAGES.find(([k]) => k === s) || [null, "Agendado"])[1];
const pad = (n) => String(n).padStart(2, "0");
const mondayOf = (date) => addDays(date, -((weekday(date) + 6) % 7));
const waPhone = (p) => { let d = String(p || "").replace(/\D/g, ""); if (d.length === 10 && d.startsWith("3")) d = "57" + d; return d; };
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 56]).join("");
const priceOf = (a) => {
  if (a.serviceValue) return Number(a.serviceValue);
  const svc = parseInt(String(a.priceDisplay || "").replace(/[^0-9]/g, ""), 10) || 0;
  const t = a.traslado || "";
  if (/gratis/i.test(t)) return svc;
  return svc + (/recogida y entrega/i.test(t) ? 9000 : /recogida|entrega/i.test(t) ? 7000 : 0);
};
const isoOf = (a) => toISODate(a.date, a.created_date);
const toEngine = (a) => ({
  date: a.date, created_date: a.created_date, time: a.time, service: a.service, duration_hours: a.durationHours,
  delivery_at: a.deliveryAt, stage: a.stage, status: a.status,
});

export default function AdminAgenda() {
  const today = nowBogota().date;
  const [week, setWeek] = useState(mondayOf(today));
  const [cfg, setCfg] = useState(parseAgenda(null));
  const [appts, setAppts] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // cita o { new: true, date }

  const load = async () => {
    setLoading(true);
    const h = await adminHeaders(false);
    const [list, c, b] = await Promise.all([
      db.appointments.list(),
      fetch("/api/appointments?action=agenda-config", { headers: h }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/appointments?action=blocks", { headers: h }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
    ]);
    setAppts(list || []);
    if (c) setCfg(parseAgenda(c));
    setBlocks(Array.isArray(b) ? b : []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const saveCfg = async (next) => {
    setCfg(next);
    await fetch("/api/appointments?action=agenda-config", { method: "PUT", headers: await adminHeaders(), body: JSON.stringify(next) });
  };

  const days = useMemo(() => Array.from({ length: 6 }, (_, i) => addDays(week, i)), [week]);
  const { cells, occ } = useMemo(() => {
    const cells = buildCells(cfg, addDays(week, -12), 30);
    return { cells, occ: occupancy(cfg, cells, appts.map(toEngine), blocks, SERVICES) };
  }, [cfg, week, appts, blocks]);

  const active = appts.filter((a) => !/cancel/.test(a.status || ""));
  const deliveryOf = (a) => {
    if (a.deliveryAt) return { date: a.deliveryAt.slice(0, 10), time: a.deliveryAt.slice(11, 16) };
    return isoOf(a) ? estimateDelivery(cfg, isoOf(a), `${apptHour(a) ?? 8}:00`, Number(a.durationHours) || serviceHours(a.service, SERVICES)) : null;
  };
  const inShop = (a, date) => { const d = deliveryOf(a); const iso = isoOf(a); return iso && iso < date && d && d.date >= date && a.stage !== "entregado"; };

  return (
    <div className="space-y-5 font-body">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-heading text-[28px] font-bold tracking-[-0.02em] text-ec-dark">Agenda</h2>
          <p className="mt-1 text-[14px] text-ec-text-muted">Toca un carro para cambiar su entrega, su estado o enviarle el enlace “Ver mi carro”.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-black/[0.1] bg-white">
            <button onClick={() => setWeek(addDays(week, -7))} className="h-10 px-3 text-[18px]" aria-label="Semana anterior">‹</button>
            <button onClick={() => setWeek(mondayOf(today))} className="h-10 border-x border-black/[0.08] px-3 text-[14px] font-semibold">Hoy</button>
            <button onClick={() => setWeek(addDays(week, 7))} className="h-10 px-3 text-[18px]" aria-label="Semana siguiente">›</button>
          </div>
          <div className="flex h-10 items-center gap-2 rounded-lg border border-black/[0.1] bg-white px-3 text-[14px]">
            <span className="text-ec-text-muted">Puestos</span>
            <button onClick={() => saveCfg({ ...cfg, bays: Math.max(1, cfg.bays - 1) })} className="h-7 w-7 rounded-md bg-neutral-100 font-bold" aria-label="Menos puestos">−</button>
            <strong className="w-5 text-center tabular-nums">{cfg.bays}</strong>
            <button onClick={() => saveCfg({ ...cfg, bays: Math.min(20, cfg.bays + 1) })} className="h-7 w-7 rounded-md bg-neutral-100 font-bold" aria-label="Más puestos">+</button>
          </div>
          <button onClick={() => setEditing({ isNew: true, date: today >= week && today <= addDays(week, 5) ? today : week, time: "08:00" })}
            className="h-10 rounded-lg bg-[#141210] px-4 text-[14px] font-semibold text-white">+ Agregar carro</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 text-[12px] text-ec-text-muted">
        <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-emerald-400" /> Puestos libres</span>
        <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-amber-300" /> Casi lleno</span>
        <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-red-400" /> Lleno</span>
        <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-neutral-300" /> Bloqueado</span>
      </div>

      {loading ? <p className="text-[14px] text-ec-text-muted">Cargando agenda…</p> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          {days.map((date) => {
            const dayCells = cells.filter((c) => c.date === date);
            const starts = active.filter((a) => isoOf(a) === date).sort((x, y) => (apptHour(x) ?? 0) - (apptHour(y) ?? 0));
            const carry = active.filter((a) => inShop(a, date));
            const isToday = date === today;
            return (
              <section key={date} className={`flex min-h-[220px] flex-col rounded-xl border bg-white p-3 ${isToday ? "border-[#D4A017]" : "border-black/[0.07]"}`}>
                <div className="mb-2 flex items-baseline justify-between">
                  <h3 className="font-heading text-[16px] font-bold capitalize text-ec-dark">{fmtDate(date)}</h3>
                  {isToday && <span className="text-[11px] font-semibold text-[#9A7009]">Hoy</span>}
                </div>
                {dayCells.length > 0 ? (
                  <div className="mb-3 flex gap-[3px]" aria-label="Ocupación por hora">
                    {dayCells.map((c) => {
                      const o = occ.get(c.key);
                      const free = cfg.bays - o;
                      const color = o === Infinity ? "bg-neutral-300" : free <= 0 ? "bg-red-400" : free === 1 && cfg.bays > 1 ? "bg-amber-300" : "bg-emerald-400";
                      return <i key={c.key} title={`${fmtHour(c.hour)} · ${o === Infinity ? "bloqueado" : `${Math.max(0, free)} de ${cfg.bays} libres`}`} className={`h-2.5 flex-1 rounded-[2px] ${color}`} />;
                    })}
                  </div>
                ) : <p className="mb-3 text-[12px] text-ec-text-muted">Cerrado</p>}

                <ul className="flex-1 space-y-2">
                  {starts.map((a) => {
                    const d = deliveryOf(a);
                    return (
                      <li key={a.id}>
                        <button onClick={() => setEditing(a)} className="w-full rounded-lg border border-black/[0.07] p-2.5 text-left transition-colors hover:border-[#D4A017]">
                          <p className="text-[12px] font-semibold tabular-nums text-ec-dark">
                            {fmtHour(apptHour(a) ?? 8)} → {d ? `${d.date !== isoOf(a) ? fmtDate(d.date) + " " : ""}${fmtHour(hourOf(d.time) ?? 17)}` : "?"}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ec-dark">{a.service}</p>
                          <p className="mt-0.5 truncate text-[12px] text-ec-text-muted">{a.clientName || "Sin nombre"}{a.placa ? ` · ${a.placa}` : ""}{a.bay ? ` · ${a.bay}` : ""}</p>
                          <span className={`mt-1.5 inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${STAGE_STYLE[a.stage || "agendado"]}`}>{stageLabel(a.stage)}</span>
                        </button>
                      </li>
                    );
                  })}
                  {carry.map((a) => (
                    <li key={`c-${a.id}`}>
                      <button onClick={() => setEditing(a)} className="w-full rounded-lg border border-dashed border-black/[0.12] px-2.5 py-2 text-left text-[12px] text-ec-text-muted hover:border-[#D4A017]">
                        Sigue en el taller: <span className="text-ec-dark">{a.clientName || a.service}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {dayCells.length > 0 && (
                  <button onClick={() => setEditing({ isNew: true, date, time: "08:00" })} className="mt-2 h-9 rounded-lg text-[13px] font-semibold text-[#9A7009] hover:bg-[#FBF6E9]">+ Agregar</button>
                )}
              </section>
            );
          })}
        </div>
      )}

      {editing && (
        <CarEditor appt={editing} cfg={cfg} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }} />
      )}
    </div>
  );
}

export function CarEditor({ appt, cfg, onClose, onSaved }) {
  const isNew = Boolean(appt.isNew);
  const initialDelivery = appt.deliveryAt
    ? { date: appt.deliveryAt.slice(0, 10), time: appt.deliveryAt.slice(11, 16) }
    : null;
  const [f, setF] = useState({
    clientName: appt.clientName || "", clientPhone: appt.clientPhone || "", service: appt.service || "",
    placa: appt.placa || "", date: appt.isNew ? appt.date : (isoOf(appt) || nowBogota().date), time: appt.isNew ? (appt.time || "08:00") : `${pad(apptHour(appt) ?? 8)}:00`,
    bay: appt.bay || "", stage: appt.stage || "",
    deliveryDate: initialDelivery?.date || "", deliveryTime: initialDelivery?.time || "",
  });
  const [saleValue, setSaleValue] = useState(String(priceOf(appt) || ""));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const auto = estimateDelivery(cfg, f.date, f.time, serviceHours(f.service, SERVICES));
  const delivery = f.deliveryDate && f.deliveryTime ? { date: f.deliveryDate, time: f.deliveryTime } : auto;
  const hoursFor = (date) => { const o = cfg.open[weekday(date)]; return o ? Array.from({ length: o[1] - o[0] + 1 }, (_, i) => o[0] + i) : []; };
  const trackUrl = (token) => `${SITE}/mi-carro/${token}`;

  const payload = () => ({
    clientName: f.clientName.trim(), clientPhone: f.clientPhone.trim(), service: f.service.trim(),
    date: spanishDate(f.date, f.time), time: f.time, bay: f.bay || null, stage: f.stage || null,
    deliveryAt: f.deliveryDate && f.deliveryTime ? `${f.deliveryDate} ${f.deliveryTime}` : null,
  });

  const save = async (extra = {}) => {
    if (!f.service.trim() || !f.date) { setMsg("Escribe el servicio y la fecha."); return null; }
    setBusy(true); setMsg("");
    try {
      const p = { ...payload(), ...extra };
      if (isNew) {
        const created = await db.appointments.create({
          ...p, placa: f.placa.trim() || undefined, status: "confirmada", channel: "manual", origin: "Agenda",
          durationHours: serviceHours(p.service, SERVICES), deliveryAt: p.deliveryAt || undefined,
          stage: p.stage || undefined, bay: p.bay || undefined, trackingToken: extra.trackingToken,
        });
        return created;
      }
      await db.appointments.update(appt.id, {
        client_name: p.clientName, client_phone: p.clientPhone, service: p.service, date: p.date, time: p.time,
        bay: p.bay, stage: p.stage, delivery_at: p.deliveryAt, placa: f.placa.trim() || null,
        ...(extra.trackingToken ? { tracking_token: extra.trackingToken } : {}),
      });
      return { ...appt, ...p };
    } catch (e) {
      setMsg("No se pudo guardar: " + (e.message || "error"));
      return null;
    } finally { setBusy(false); }
  };

  const sendLink = async () => {
    const token = appt.trackingToken || newToken();
    const ok = await save(appt.trackingToken ? {} : { trackingToken: token });
    if (!ok) return;
    const text = `Hola ${f.clientName.split(" ")[0] || ""}, este es el enlace para seguir tu ${appt.vehicleType ? appt.vehicleType.toLowerCase() : "vehículo"} en Esteticar: estado, hora de entrega y cámara en vivo mientras lo trabajamos.\n\n${trackUrl(token)}`;
    window.open(`https://wa.me/${waPhone(f.clientPhone)}?text=${encodeURIComponent(text)}`, "_blank");
    onSaved();
  };

  const notifyReady = () => {
    const d = delivery ? `${fmtDate(delivery.date)} ${fmtHour(hourOf(delivery.time) ?? 17)}` : "";
    const text = `Hola ${f.clientName.split(" ")[0] || ""}, tu vehículo ya está listo en Esteticar. ${d ? `Te lo tenemos para la entrega: ${d}.` : ""} Puedes pagar con Nequi, Daviplata, Bre-B, tarjeta o efectivo.`;
    window.open(`https://wa.me/${waPhone(f.clientPhone)}?text=${encodeURIComponent(text)}`, "_blank");
  };

  const deliverAndSell = async () => {
    const value = parseInt(String(saleValue).replace(/[^0-9]/g, ""), 10);
    if (!value) { setMsg("Escribe el valor cobrado."); return; }
    const saved = await save({ stage: "entregado" });
    if (!saved) return;
    setBusy(true);
    try {
      const r = await fetch("/api/capi", { method: "POST", headers: await adminHeaders(), body: JSON.stringify({ appointment: { ...appt, ...saved, id: appt.id }, kind: "purchase", value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      onSaved();
    } catch (e) {
      setMsg("Se marcó entregado, pero la venta no se registró: " + e.message);
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!window.confirm("¿Cancelar esta cita?")) return;
    await db.appointments.update(appt.id, { status: "cancelada" });
    onSaved();
  };

  const input = "h-11 w-full rounded-lg border border-black/[0.12] bg-white px-3 text-[15px] outline-none focus:border-[#D4A017]";
  const label = "mb-1 block text-[12px] font-semibold text-ec-text-muted";

  return (
    <div className="fixed inset-0 z-[80] flex justify-end bg-black/30" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={isNew ? "Agregar carro" : "Editar carro"}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-[#FAFAF8] p-5 font-body shadow-2xl">
        <div className="mb-4 flex items-start justify-between">
          <h3 className="font-heading text-xl text-ec-dark">{isNew ? "Agregar carro" : f.clientName || "Carro"}</h3>
          <button onClick={onClose} className="h-9 w-9 rounded-full text-[18px] hover:bg-black/5" aria-label="Cerrar">✕</button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><label className={label}>Servicio</label>
            <input list="agenda-servicios" value={f.service} onChange={set("service")} className={input} placeholder="Ej: Tratamiento 3 en 1 a Máquina" />
            <datalist id="agenda-servicios">{OFFER.map((s) => <option key={s.id} value={s.name} />)}</datalist>
          </div>
          <div><label className={label}>Cliente</label><input value={f.clientName} onChange={set("clientName")} className={input} /></div>
          <div><label className={label}>Celular</label><input type="tel" value={f.clientPhone} onChange={set("clientPhone")} className={input} /></div>
          <div><label className={label}>Placa</label><input value={f.placa} onChange={set("placa")} className={`${input} uppercase`} /></div>
          <div><label className={label}>Puesto</label>
            <select value={f.bay} onChange={set("bay")} className={input}>
              <option value="">Sin asignar</option>
              {Array.from({ length: cfg.bays }, (_, i) => `Puesto ${i + 1}`).map((b) => <option key={b}>{b}</option>)}
            </select>
          </div>

          <div><label className={label}>Entra</label><input type="date" value={f.date} onChange={set("date")} className={input} /></div>
          <div><label className={label}>Hora</label>
            <select value={f.time} onChange={set("time")} className={input}>
              {hoursFor(f.date).slice(0, -1).map((h) => <option key={h} value={`${pad(h)}:00`}>{fmtHour(h)}</option>)}
            </select>
          </div>
          <div><label className={label}>Se entrega</label><input type="date" value={f.deliveryDate || auto?.date || ""} onChange={set("deliveryDate")} className={input} /></div>
          <div><label className={label}>Hora de entrega</label>
            <select value={f.deliveryTime || auto?.time || ""} onChange={(e) => setF((p) => ({ ...p, deliveryTime: e.target.value, deliveryDate: p.deliveryDate || auto?.date || p.date }))} className={input}>
              {hoursFor(f.deliveryDate || auto?.date || f.date).map((h) => <option key={h} value={`${pad(h)}:00`}>{fmtHour(h)}</option>)}
            </select>
          </div>
          <p className="col-span-2 -mt-1 text-[12px] text-ec-text-muted">
            {f.deliveryDate ? <>Entrega puesta a mano. <button className="font-semibold text-[#9A7009] underline" onClick={() => setF((p) => ({ ...p, deliveryDate: "", deliveryTime: "" }))}>Calcular según el servicio</button></> : "Calculada según el servicio. Cámbiala si quieres."}
          </p>
        </div>

        {!isNew && (
          <div className="mt-5">
            <p className={label}>Estado</p>
            <div className="grid grid-cols-2 gap-2">
              {STAGES.filter(([k]) => k !== "entregado").map(([k, l]) => (
                <button key={k} onClick={() => setF((p) => ({ ...p, stage: k }))}
                  className={`h-10 rounded-lg text-[13px] font-semibold ${f.stage === k ? "bg-[#141210] text-white" : "border border-black/[0.12] bg-white text-ec-dark"}`}>{l}</button>
              ))}
            </div>
          </div>
        )}

        {msg && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">{msg}</p>}

        <div className="mt-5 grid gap-2">
          <button disabled={busy} onClick={async () => { if (await save()) onSaved(); }} className="h-12 rounded-lg bg-[#141210] text-[15px] font-semibold text-white disabled:opacity-40">
            {busy ? "Guardando…" : isNew ? "Agregar a la agenda" : "Guardar cambios"}
          </button>
          {!isNew && f.clientPhone && (
            <>
              <button disabled={busy} onClick={sendLink} className="h-12 rounded-lg bg-[#1FAF55] text-[15px] font-semibold text-white disabled:opacity-40">
                Enviar “Ver mi carro” por WhatsApp
              </button>
              {appt.trackingToken && (
                <button onClick={() => navigator.clipboard?.writeText(trackUrl(appt.trackingToken))} className="h-10 text-[13px] font-semibold text-ec-text-muted underline">Copiar enlace de seguimiento</button>
              )}
              {f.stage === "listo" && (
                <button onClick={notifyReady} className="h-11 rounded-lg border border-[#1FAF55] text-[14px] font-semibold text-[#14804a]">Avisar por WhatsApp que está listo</button>
              )}
            </>
          )}
        </div>

        {!isNew && appt.stage !== "entregado" && (
          <div className="mt-6 rounded-xl border border-black/[0.08] bg-white p-4">
            <p className="text-[14px] font-semibold text-ec-dark">Entregar y registrar la venta</p>
            <p className="mt-1 text-[12px] text-ec-text-muted">Escribe lo que pagó. Así Meta aprende qué anuncios traen ventas reales.</p>
            <div className="mt-3 flex gap-2">
              <input inputMode="numeric" value={saleValue} onChange={(e) => setSaleValue(e.target.value)} aria-label="Valor cobrado" className={`${input} tabular-nums`} />
              <button disabled={busy} onClick={deliverAndSell} className="h-11 shrink-0 rounded-lg bg-[#D4A017] px-4 text-[14px] font-bold text-[#141210] disabled:opacity-40">Entregado</button>
            </div>
          </div>
        )}
        {!isNew && appt.stage === "entregado" && <p className="mt-6 text-[13px] text-ec-text-muted">Entregado{appt.saleValue ? ` · pagó $${Number(appt.saleValue).toLocaleString("es-CO")}` : ""}.</p>}

        {!isNew && <button onClick={cancel} className="mt-6 h-10 text-[13px] font-semibold text-red-600">Cancelar cita</button>}
      </div>
    </div>
  );
}
