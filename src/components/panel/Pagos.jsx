import React, { useState } from "react";
import { money, firstName, whenLabel, isPickup, openWA, dayLabel, PAY } from "./lib";
import { fmtHour } from "../../lib/agenda";
import { Btn, Icon, Card, Chip, Segmented, Empty, useUI } from "./ui";
import { decidePayment } from "./CitaSheet";

export default function Pagos({ data, today, onOpen, reload }) {
  const [tab, setTab] = useState("revisar");
  const web = data.appts.filter((a) => a.deposit_amount || a.payment_status);
  const groups = {
    revisar: web.filter((a) => a.payment_status === "por_revisar"),
    falta: web.filter((a) => a.payment_status === "pendiente" && !a.cancelled && a.iso >= today),
    aprobados: web.filter((a) => a.payment_status === "aprobado").sort((a, b) => String(b.paid_at || b.iso).localeCompare(String(a.paid_at || a.iso))),
    rechazados: web.filter((a) => a.payment_status === "rechazado"),
  };
  const list = groups[tab];
  const totalApproved = groups.aprobados.reduce((n, a) => n + (Number(a.deposit_amount) || 0), 0);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-[28px] font-extrabold tracking-[-0.03em] text-[#141210] sm:text-[34px]">Pagos</h1>
          <p className="text-[14px] text-[#6b645b]">La app lee cada comprobante. Si todo cuadra, confirma sola; si no, queda aquí para que lo revises.</p>
        </div>
      </div>
      <div className="-mx-4 mb-5 overflow-x-auto px-4 [scrollbar-width:none]">
        <Segmented value={tab} onChange={setTab} options={[
          ["revisar", `Por revisar · ${groups.revisar.length}`],
          ["falta", `Sin comprobante · ${groups.falta.length}`],
          ["aprobados", `Aprobados · ${groups.aprobados.length}`],
          ["rechazados", `Rechazados · ${groups.rechazados.length}`],
        ]} />
      </div>

      {tab === "aprobados" && groups.aprobados.length > 0 && (
        <p className="mb-4 text-[14px] text-[#6b645b]">Anticipos recibidos: <strong className="text-[#141210]">{money(totalApproved)}</strong></p>
      )}

      {!list.length ? (
        <Empty icon="card" title={tab === "revisar" ? "Nada por revisar" : "Nada por aquí"}
          text={tab === "revisar" ? "Cuando un comprobante no se pueda verificar solo, aparece aquí." : tab === "falta" ? "Todas las reservas próximas tienen su comprobante." : undefined} />
      ) : tab === "revisar" ? (
        <div className="grid gap-3 lg:grid-cols-2">{list.map((a) => <ReviewCard key={a.id} a={a} today={today} onOpen={onOpen} reload={reload} />)}</div>
      ) : (
        <div className="grid gap-2 md:grid-cols-2">
          {list.map((a) => (
            <Card key={a.id} className="flex items-center gap-3 p-3">
              <button onClick={() => onOpen(a)} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[15px] font-semibold text-[#141210]">{a.client_name}</span>
                <span className="block truncate text-[13px] text-[#6b645b]">{a.service} · {whenLabel(a, today)}</span>
                <span className="mt-1 flex gap-1.5"><Chip className={PAY[a.payment_status]?.chip}>{money(a.deposit_amount)}</Chip>{a.attribution?.receipt?.ok && <Chip className="bg-emerald-50 text-emerald-700">Verificado por la app</Chip>}</span>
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

function ReviewCard({ a, today, onOpen, reload }) {
  const ui = useUI();
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(false);
  const r = a.attribution?.receipt;
  const go = async (ok) => {
    setBusy(true);
    try { if (await decidePayment(a, ok, ui)) reload(); else setBusy(false); }
    catch (e) { ui.toast(e.message, { tone: "error" }); setBusy(false); }
  };
  const pdf = /\.pdf$/i.test(a.receipt_path || "");
  return (
    <Card className="overflow-hidden !ring-2 !ring-[#D4A017]/45">
      <div className="flex gap-4 p-4">
        {a.receipt_url ? (pdf
          ? <a href={a.receipt_url} target="_blank" rel="noreferrer" className="flex h-36 w-28 shrink-0 items-center justify-center rounded-xl bg-[#141210]/[0.05] text-[13px] font-semibold underline">Ver PDF</a>
          : <button onClick={() => setZoom(true)} className="h-36 w-28 shrink-0 overflow-hidden rounded-xl bg-[#141210]/[0.05]" aria-label="Ver comprobante en grande"><img src={a.receipt_url} alt={`Comprobante de ${a.client_name}`} className="h-full w-full object-cover" /></button>)
          : <span className="flex h-36 w-28 shrink-0 items-center justify-center rounded-xl bg-[#141210]/[0.05] text-[12px] text-[#8a8278]">Sin imagen</span>}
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
          {r.motivos?.length > 0 && <p className="mt-1 flex items-start gap-1.5 font-medium text-amber-800"><Icon name="alert" size={15} className="mt-0.5" />{r.motivos.join(" · ")}</p>}
        </div>
      )}
      <div className="border-t border-[#141210]/[0.06] px-4 pb-4 pt-3">
        <p className="mb-3 text-[13px] text-[#6b645b]">Revisa en Nequi o Bancolombia que llegaron {money(a.deposit_amount)}.</p>
        <div className="flex gap-2">
          <Btn v="green" s="lg" className="flex-1" disabled={busy} onClick={() => go(true)}><Icon name="check" size={18} />{busy ? "Confirmando…" : "Sí llegó · Confirmar"}</Btn>
          <Btn v="soft" s="lg" disabled={busy} onClick={() => go(false)}>No llegó</Btn>
        </div>
        <p className="mt-2.5 text-[12px] text-[#8a8278]">Al confirmar, el cliente recibe su WhatsApp y la venta de {money(a.service_value)} queda registrada en Meta.</p>
      </div>
      {zoom && (
        <button onClick={() => setZoom(false)} className="fixed inset-0 z-[96] flex items-center justify-center bg-[#141210]/85 p-4" aria-label="Cerrar">
          <img src={a.receipt_url} alt="Comprobante" className="max-h-full max-w-full rounded-xl" />
        </button>
      )}
    </Card>
  );
}
