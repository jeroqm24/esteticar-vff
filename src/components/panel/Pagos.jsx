import React, { useState } from "react";
import { money, firstName, whenLabel, isPickup, openWA, dayLabel, PAY, paidOf, restOf } from "./lib";
import { fmtHour, addDays, fmtDate } from "../../lib/agenda";
import { Btn, Icon, Card, Chip, FilterTabs, Empty, useUI } from "./ui";
import { decidePayment } from "./CitaSheet";

const dayOf = (ts) => (ts ? new Date(new Date(ts).getTime() - 5 * 3600e3).toISOString().slice(0, 10) : "");
const timeOf = (ts) => {
  if (!ts) return "";
  const d = new Date(new Date(ts).getTime() - 5 * 3600e3);
  const h = d.getUTCHours(), m = String(d.getUTCMinutes()).padStart(2, "0");
  return `${h % 12 || 12}:${m} ${h < 12 ? "a. m." : "p. m."}`;
};
const whenDone = (ts, today) => {
  const d = dayOf(ts);
  if (!d) return "";
  const day = d === today ? "hoy" : d === addDays(today, -1) ? "ayer" : dayLabel(d, today).toLowerCase();
  return `${day}, ${timeOf(ts)}`;
};
const isAuto = (a) => a.payment_status === "aprobado" && a.attribution?.receipt?.ok === true;

export default function Pagos({ data, today, onOpen, reload }) {
  const web = data.appts.filter((a) => a.deposit_amount || a.payment_status);
  const byPaid = (a, b) => String(b.paid_at || b.created_date || "").localeCompare(String(a.paid_at || a.created_date || ""));
  const groups = {
    revisar: web.filter((a) => a.payment_status === "por_revisar"),
    auto: web.filter(isAuto).sort(byPaid),
    mano: web.filter((a) => a.payment_status === "aprobado" && !isAuto(a)).sort(byPaid),
    falta: web.filter((a) => a.payment_status === "pendiente" && !a.cancelled && a.iso >= today),
    rechazados: web.filter((a) => a.payment_status === "rechazado").sort(byPaid),
  };
  const [tab, setTab] = useState(groups.revisar.length ? "revisar" : "auto");
  const list = groups[tab];

  // Resumen de los últimos 30 días
  const since = addDays(today, -29);
  const aprob30 = [...groups.auto, ...groups.mano].filter((a) => dayOf(a.paid_at || a.created_date) >= since);
  const auto30 = aprob30.filter(isAuto);
  const recibido30 = aprob30.reduce((n, a) => n + paidOf(a), 0);
  const autoHoy = groups.auto.filter((a) => dayOf(a.paid_at) === today).length;
  const pctAuto = aprob30.length ? Math.round((auto30.length / aprob30.length) * 100) : null;

  return (
    <div>
      <div className="mb-4 lg:mb-5">
        <h1 className="font-heading text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-[#141210] sm:text-[34px]">Pagos</h1>
        <p className="hidden text-[14px] text-[#6b645b] lg:block">La app lee cada comprobante. Si todo cuadra, confirma la reserva sola y le escribe al cliente; si algo no cuadra, queda en "Por revisar".</p>
      </div>

      {/* Resumen */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:mb-5 lg:grid-cols-4 lg:gap-3">
        <Stat dark label="Confirmados solos" value={auto30.length} sub={autoHoy ? `${autoHoy} hoy · últimos 30 días` : "últimos 30 días"} onClick={() => setTab("auto")} />
        <Stat label="Pagos recibidos" value={money(recibido30)} sub={`${aprob30.length} pagos · 30 días`} />
        <Stat className="hidden lg:block" label="Por revisar" value={groups.revisar.length} sub={groups.revisar.length ? "necesitan tu ojo" : "todo al día"} warn={groups.revisar.length > 0} onClick={() => setTab("revisar")} />
        <Stat className="hidden lg:block" label="Sin revisión manual" value={pctAuto === null ? "—" : `${pctAuto} %`} sub="de los pagos se confirmaron solos" />
      </div>

      <FilterTabs className="mb-4 lg:mb-5" value={tab} onChange={setTab} options={[
        ["revisar", "Por revisar", groups.revisar.length],
        ["auto", "Automáticos", groups.auto.length],
        ["mano", "Confirmados a mano", groups.mano.length],
        ["falta", "Sin comprobante", groups.falta.length],
        ["rechazados", "Rechazados", groups.rechazados.length],
      ]} />

      {!list.length ? (
        <Empty icon={tab === "auto" ? "sparkle" : "card"}
          title={{ revisar: "Nada por revisar", auto: "Aún no hay pagos confirmados solos", mano: "Nada por aquí", falta: "Nada por aquí", rechazados: "Ningún pago rechazado" }[tab]}
          text={{
            revisar: "Cuando un comprobante no se pueda verificar solo, aparece aquí.",
            auto: "Cuando un cliente suba un comprobante que cuadre (monto, cuenta del negocio y fecha), la reserva se confirma sola y queda registrada aquí.",
            falta: "Todas las reservas próximas tienen su comprobante.",
          }[tab]} />
      ) : tab === "revisar" ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">{list.map((a) => <ReviewCard key={a.id} a={a} today={today} onOpen={onOpen} reload={reload} />)}</div>
      ) : tab === "auto" ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">{list.map((a) => <AutoCard key={a.id} a={a} today={today} onOpen={onOpen} reload={reload} />)}</div>
      ) : (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {list.map((a) => (
            <Card key={a.id} className="flex items-center gap-3 p-3">
              <button onClick={() => onOpen(a)} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[15px] font-semibold text-[#141210]">{a.client_name}</span>
                <span className="block truncate text-[13px] text-[#6b645b]">{a.service} · {whenLabel(a, today)}</span>
                <span className="mt-1 flex flex-wrap gap-1.5">
                  <Chip className={PAY[a.payment_status]?.chip}>{a.payment_status === "aprobado" ? `Pagó ${money(paidOf(a))}` : money(a.deposit_amount)}</Chip>
                  {a.payment_status === "aprobado" && restOf(a) !== null && <Chip className="bg-[#141210]/[0.05] text-[#4a443d]">{restOf(a) > 0 ? `Falta ${money(restOf(a))}` : "Pagó todo"}</Chip>}
                  {tab === "mano" && a.paid_at && <Chip className="bg-[#141210]/[0.05] text-[#4a443d]">Confirmado {whenDone(a.paid_at, today)}</Chip>}
                </span>
              </button>
              {tab === "falta" && a.client_phone && (
                <Btn v="soft" s="sm" onClick={() => openWA(a.client_phone, `Hola ${firstName(a.client_name)}, vimos tu reserva ${a.confirmation_code || ""} en Esteticar para el ${dayLabel(a.iso, today).toLowerCase()} a las ${fmtHour(a.hour ?? 8)}. Para confirmarla nos falta el comprobante del anticipo de ${money(a.deposit_amount)}. ¿Nos lo envías por aquí?`)}>
                  <Icon name="chat" size={15} />Pedir
                </Btn>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub, dark, warn, onClick, className = "" }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={`${className} rounded-[20px] p-4 text-left ring-1 transition sm:p-5 ${onClick ? "active:scale-[.99]" : ""} ${
      dark ? "bg-[#141210] ring-[#141210] hover:bg-black" : warn ? "bg-[#FBF3DC] ring-[#D4A017]/40" : "bg-white ring-[#141210]/[0.07] hover:ring-[#141210]/15"}`}>
      <p className={`flex items-center gap-1.5 text-[13px] font-medium ${dark ? "font-semibold text-white" : "text-[#6b645b]"}`}>{dark && <Icon name="sparkle" size={14} className="text-[#D4A017]" />}{label}</p>
      <p className={`mt-2 font-heading text-[24px] font-extrabold leading-none tabular-nums sm:text-[30px] ${dark ? "text-[#D4A017]" : "text-[#141210]"}`}>{value}</p>
      <p className={`mt-2 text-[12px] ${dark ? "text-white/75" : "text-[#8a8278]"}`}>{sub}</p>
    </Tag>
  );
}

function Thumb({ a, onZoom }) {
  const pdf = /\.pdf$/i.test(a.receipt_path || "");
  if (!a.receipt_url) return <span className="flex h-36 w-28 shrink-0 items-center justify-center rounded-xl bg-[#141210]/[0.05] text-[12px] text-[#8a8278]">Sin imagen</span>;
  if (pdf) return <a href={a.receipt_url} target="_blank" rel="noreferrer" className="flex h-36 w-28 shrink-0 items-center justify-center rounded-xl bg-[#141210]/[0.05] text-[13px] font-semibold underline">Ver PDF</a>;
  return (
    <button onClick={onZoom} className="group relative h-36 w-28 shrink-0 overflow-hidden rounded-xl bg-[#141210]/[0.05]" aria-label="Ver comprobante en grande">
      <img src={a.receipt_url} alt={`Comprobante de ${a.client_name}`} className="h-full w-full object-cover transition group-hover:scale-105" />
    </button>
  );
}

function Zoom({ a, onClose }) {
  return (
    <button onClick={onClose} className="fixed inset-0 z-[96] flex items-center justify-center bg-[#141210]/85 p-4" aria-label="Cerrar">
      <img src={a.receipt_url} alt="Comprobante" className="max-h-full max-w-full rounded-xl" />
    </button>
  );
}

// Pago que la app confirmó sola: qué leyó y qué revisó
function AutoCard({ a, today, onOpen, reload }) {
  const ui = useUI();
  const [zoom, setZoom] = useState(false);
  const [busy, setBusy] = useState(false);
  const r = a.attribution?.receipt || {};
  const undo = async () => {
    setBusy(true);
    try { if (await decidePayment(a, false, ui)) reload(); else setBusy(false); }
    catch (e) { ui.toast(e.message, { tone: "error" }); setBusy(false); }
  };
  const checks = [
    ["Monto", r.monto ? `${money(r.monto)} (anticipo ${money(a.deposit_amount)})` : `anticipo ${money(a.deposit_amount)}`],
    ["Al entregar", restOf(a) === null ? "según el valor del servicio" : restOf(a) > 0 ? `falta cobrar ${money(restOf(a))}` : "nada, pagó todo"],
    ["Cuenta del negocio", [r.banco, r.destino].filter(Boolean).join(" · ") || "coincide"],
    ["Fecha", r.fecha && /^\d{4}-\d{2}-\d{2}$/.test(r.fecha) ? fmtDate(r.fecha) : r.fecha || "reciente"],
    ["Comprobante único", r.referencia ? `Ref. ${r.referencia}` : "no repetido"],
  ];
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-[#141210]/[0.06] bg-emerald-50/70 px-4 py-2.5 text-[13px] font-semibold text-emerald-800">
        <Icon name="sparkle" size={15} />Confirmado solo{a.paid_at || r.checked_at ? ` · ${whenDone(a.paid_at || r.checked_at, today)}` : ""}
      </div>
      <div className="flex gap-4 p-4">
        <Thumb a={a} onZoom={() => setZoom(true)} />
        <button onClick={() => onOpen(a)} className="min-w-0 flex-1 text-left">
          <p className="font-heading text-[26px] font-extrabold leading-none tabular-nums text-[#141210]">{money(paidOf(a))}</p>
          <p className="mt-1 text-[12px] font-semibold text-[#6b645b]">{restOf(a) === null ? "pagado" : restOf(a) > 0 ? `de ${money(a.service_value)} · falta ${money(restOf(a))}` : "pagó el servicio completo"}</p>
          <p className="mt-2 truncate text-[16px] font-semibold text-[#141210]">{a.client_name}</p>
          <p className="truncate text-[14px] text-[#6b645b]">{a.service}</p>
          <p className="text-[14px] text-[#6b645b]">{whenLabel(a, today)}{isPickup(a) ? " · recogida" : ""}</p>
          {a.confirmation_code && <p className="mt-1 text-[12px] font-medium tracking-wide text-[#8a8278]">{a.confirmation_code}</p>}
        </button>
      </div>
      <ul className="mx-4 mb-3 space-y-1.5 rounded-2xl bg-[#F7F5F0] px-3.5 py-3 text-[13px]">
        {checks.map(([k, v]) => (
          <li key={k} className="flex items-start gap-2">
            <span className="mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Icon name="check" size={11} strokeWidth={3} /></span>
            <span className="min-w-0"><span className="font-semibold text-[#141210]">{k}:</span> <span className="text-[#6b645b]">{v}</span></span>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2 border-t border-[#141210]/[0.06] px-4 py-3">
        <p className="min-w-0 flex-1 text-[12px] text-[#8a8278]">El cliente recibió su confirmación y la venta quedó registrada en Meta.</p>
        <Btn v="soft" s="sm" disabled={busy} onClick={undo}>No llegó</Btn>
      </div>
      {zoom && <Zoom a={a} onClose={() => setZoom(false)} />}
    </Card>
  );
}

function ReviewCard({ a, today, onOpen, reload }) {
  const ui = useUI();
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(false);
  const r = a.attribution?.receipt;
  const [amount, setAmount] = useState(String(r?.monto || a.deposit_amount || ""));
  const amt = parseInt(String(amount).replace(/\D/g, ""), 10) || 0;
  const go = async (ok) => {
    setBusy(true);
    try { if (await decidePayment(a, ok, ui, ok ? amt || null : null)) reload(); else setBusy(false); }
    catch (e) { ui.toast(e.message, { tone: "error" }); setBusy(false); }
  };
  return (
    <Card className="overflow-hidden !ring-2 !ring-[#D4A017]/45">
      <div className="flex gap-4 p-4">
        <Thumb a={a} onZoom={() => setZoom(true)} />
        <button onClick={() => onOpen(a)} className="min-w-0 flex-1 text-left">
          <p className="text-[13px] font-semibold text-[#8a650a]">Anticipo esperado</p>
          <p className="font-heading text-[28px] font-extrabold leading-none tabular-nums text-[#141210]">{money(a.deposit_amount)}</p>
          <p className="mt-2 truncate text-[16px] font-semibold text-[#141210]">{a.client_name}</p>
          <p className="truncate text-[14px] text-[#6b645b]">{a.service}</p>
          <p className="text-[14px] text-[#6b645b]">{whenLabel(a, today)}{isPickup(a) ? " · recogida" : ""}</p>
        </button>
      </div>
      {r && (
        <div className="mx-4 mb-3 rounded-2xl bg-[#F7F5F0] px-3.5 py-3 text-[13px]">
          <p className="font-semibold text-[#141210]">Lo que leyó la app{r.monto ? `: ${money(r.monto)}` : ""}{r.banco ? ` · ${r.banco}` : ""}{r.fecha ? ` · ${r.fecha}` : ""}</p>
          {r.destino && <p className="text-[#6b645b]">Destino: {r.destino}{r.destinatario ? ` (${r.destinatario})` : ""}{r.referencia ? ` · Ref. ${r.referencia}` : ""}</p>}
          {r.motivos?.length > 0 && <p className="mt-1 flex items-start gap-1.5 font-medium text-amber-800"><Icon name="alert" size={15} className="mt-0.5" />Por qué no se confirmó solo: {r.motivos.join(" · ")}</p>}
        </div>
      )}
      <div className="border-t border-[#141210]/[0.06] px-4 pb-4 pt-3">
        <label className="mb-3 block">
          <span className="text-[13px] text-[#6b645b]">Revisa en Nequi o Bancolombia cuánto llegó (anticipo: {money(a.deposit_amount)}; si pagó todo, pon el total):</span>
          <span className="mt-1.5 flex items-center gap-2">
            <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Monto que llegó"
              className="h-11 w-40 rounded-xl bg-white px-3 text-[16px] font-semibold tabular-nums ring-1 ring-[#141210]/15 focus:outline-none focus:ring-2 focus:ring-[#D4A017]" />
            {a.service_value ? <span className="text-[13px] text-[#6b645b]">{amt >= a.service_value ? "Pagó todo" : `Faltaría ${money(Math.max(0, a.service_value - amt))}`}</span> : null}
          </span>
        </label>
        <div className="flex gap-2">
          <Btn v="green" s="lg" className="flex-1" disabled={busy} onClick={() => go(true)}><Icon name="check" size={18} />{busy ? "Confirmando…" : "Sí llegó · Confirmar"}</Btn>
          <Btn v="soft" s="lg" disabled={busy} onClick={() => go(false)}>No llegó</Btn>
        </div>
        <p className="mt-2.5 text-[12px] text-[#8a8278]">Al confirmar, el cliente recibe su WhatsApp y la venta de {money(a.service_value)} queda registrada en Meta.</p>
      </div>
      {zoom && <Zoom a={a} onClose={() => setZoom(false)} />}
    </Card>
  );
}
