import React, { useMemo, useState } from "react";
import { SERVICES, OFFER, priceOn, sizeOf } from "../../lib/constants";
import { fmtDate, fmtHour, weekday, spanishDate, serviceHours, estimateDelivery, hourOf } from "../../lib/agenda";
import {
  api, money, cap, firstName, prettyPhone, telLink, openWA, last10, isPickup, stageOf, priceOf,
  inviteWeb, STAGES, STAGE, NEXT_STAGE, PAY, CHANNEL, SITE, ADDRESS, dayLabel, longDate, freeByHour, closedReason, isBlocked, norm, paidOf, restOf,
} from "./lib";
import { Btn, Icon, Chip, Avatar, Sheet, Field, inputCls, Segmented, useUI } from "./ui";
import { DateField } from "./DatePicker";
import { LOYALTY, isRedeemed, isWebBooking } from "../../lib/loyalty";

const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (x) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 32]).join("");

// ─── Pagos: aprobar / rechazar (lo usan la ficha y la pestaña Pagos) ────────
export async function decidePayment(a, approve, ui, amount = null) {
  if (!approve) {
    const ok = await ui.confirm({
      title: "¿El pago no llegó?", danger: true, confirm: "Sí, no llegó",
      text: `La reserva de ${firstName(a.client_name)} se cancela y le avisamos por WhatsApp para que envíe el comprobante de nuevo.`,
    });
    if (!ok) return null;
  }
  const send = (force) => api("/api/appointments?action=payment-decision", { method: "POST", body: JSON.stringify({ id: a.id, approve, amount, force }) });
  let row;
  try { row = await send(false); }
  catch (e) {
    if (!e.full) throw e;
    if (!(await ui.confirm({ title: "Esa hora ya se ocupó", text: `La reserva de ${firstName(a.client_name)} estaba cancelada y otra cita tomó su puesto. Puedes confirmarla igual, o editarla primero y ponerle otra hora.`, confirm: "Confirmar igual", cancel: "Mejor la edito" }))) return null;
    row = await send(true);
  }
  if (!row.wa_sent) {
    const where = isPickup(a) && a.address ? `Pasamos por tu vehículo a ${a.address}.${row.pickup_note ? `\n\n${row.pickup_note}` : ""}` : `Te esperamos en ${ADDRESS}.`;
    openWA(a.client_phone, approve
      ? `Hola ${firstName(a.client_name)}, verificamos tu pago y tu reserva quedó confirmada.\n\n${a.service}\n${cap(fmtDate(a.iso))}, ${fmtHour(a.hour ?? 8)}\n${where}${row.tracking_token ? `\n\nSigue tu vehículo aquí: ${SITE}/mi-carro/${row.tracking_token}` : ""}`
      : `Hola ${firstName(a.client_name)}, no pudimos verificar el pago de tu reserva ${a.confirmation_code || ""}. ¿Nos envías de nuevo el comprobante por aquí?`);
  }
  ui.toast(approve
    ? `Reserva confirmada${row.meta_sent ? " · venta registrada en Meta" : ""}${row.wa_sent ? " · WhatsApp enviado" : ""}`
    : "Pago rechazado. Le avisamos al cliente.");
  return row;
}

// ─── Ficha de la cita ───────────────────────────────────────────────────────
export function CitaSheet({ appt, data, today, onClose, onChanged, changeAppt, onEdit, onOpen, onChat, hide }) {
  const ui = useUI();
  const a = appt;
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState(a.notes || "");
  const [askValue, setAskValue] = useState(false);
  const redeemed = isRedeemed(a);
  const [value, setValue] = useState(String(redeemed ? Math.max(0, (priceOf(a) || 0) - LOYALTY.rewardValue) : priceOf(a) || ""));
  const stage = stageOf(a);
  const pay = PAY[a.payment_status];
  const history = useMemo(() => data.appts
    .filter((x) => x.id !== a.id && last10(x.client_phone) && last10(x.client_phone) === last10(a.client_phone))
    .sort((x, y) => String(y.iso).localeCompare(String(x.iso))), [data.appts, a]);

  // Se ve al instante y se guarda por detrás. Devuelve si quedó guardado.
  const patch = (updates, msg, run) => {
    const saving = changeAppt(a.id, updates, run);
    if (msg) ui.toast(msg);
    return saving.then(() => true, (e) => { ui.toast(`No se guardó: ${e.message}`, { tone: "error" }); return false; });
  };

  const setStage = (s) => {
    if (s === stage) return;
    if (s === "entregado" && a.payment_status !== "aprobado" && !a.sale_value) { setAskValue(true); return; }
    patch({ stage: s }, `Marcado como ${STAGE[s].label.toLowerCase()}`);
    if (s === "listo") {
      const back = isPickup(a) && a.address ? "Te lo llevamos a la dirección que nos diste." : `Puedes pasar por él a ${ADDRESS}.`;
      const r = a.payment_status === "aprobado" ? restOf(a) : null;
      const rest = r === null ? "" : r > 0 ? ` Queda pendiente ${money(r)}.` : " Ya está pago en su totalidad.";
      openWA(a.client_phone, `Hola ${firstName(a.client_name)}, tu vehículo ya está listo. ${back}${rest}`);
    }
  };

  const deliverWithValue = () => {
    const v = parseInt(String(value).replace(/\D/g, ""), 10);
    if (!(v > 0) && !(redeemed && v === 0)) return; // $0 solo si es la lavada gratis de la tarjeta
    const updates = { stage: "entregado", sale_value: v };
    setAskValue(false);
    patch(updates, v > 0 ? `Entregado · venta de ${money(v)} registrada` : "Entregado · lavada gratis de la tarjeta", async () => {
      // Venta del taller: queda registrada y se envía a Meta para medir qué anuncios traen clientes
      if (v > 0) await api("/api/capi", { method: "POST", body: JSON.stringify({ appointment: a, kind: "purchase", value: v }) }).catch(() => {});
      return api("/api/appointments", { method: "PATCH", body: JSON.stringify({ id: a.id, updates }) });
    });
  };

  const ensureToken = async () => {
    let token = a.tracking_token;
    if (!token) { token = newToken(); await api("/api/appointments", { method: "PATCH", body: JSON.stringify({ id: a.id, updates: { tracking_token: token } }) }); onChanged(); }
    return token;
  };

  const trackingLink = async (send) => {
    const token = await ensureToken();
    const url = `${SITE}/mi-carro/${token}`;
    if (send) openWA(a.client_phone, `Hola ${firstName(a.client_name)}, aquí puedes seguir tu vehículo en Esteticar: estado y hora de entrega.\n\n${url}`);
    else { await navigator.clipboard?.writeText(url).catch(() => {}); ui.toast("Enlace copiado"); }
  };

  // Tarjeta de fidelidad: aplicar o quitar el premio en esta cita (el servidor valida que alcance)
  const redeem = async (undo) => {
    if (!undo && !(await ui.confirm({ title: "¿Aplicar la Lavada Esencial gratis?", text: `Se usa el premio de la tarjeta de ${firstName(a.client_name) || "este cliente"} en esta cita. Si pidió otro servicio, se descuentan ${money(LOYALTY.rewardValue)}.`, confirm: "Aplicar premio", cancel: "No" }))) return;
    setBusy(true);
    try {
      await api("/api/appointments?action=loyalty-redeem", { method: "POST", body: JSON.stringify({ id: a.id, undo: !!undo }) });
      setValue(String(undo ? priceOf(a) || "" : Math.max(0, (priceOf(a) || 0) - LOYALTY.rewardValue)));
      ui.toast(undo ? "Premio devuelto a la tarjeta" : "Premio aplicado en esta cita");
      onChanged();
    } catch (e) { ui.toast(e.message, { tone: "error" }); }
    setBusy(false);
  };

  const sendCard = async () => {
    const c = a.loyalty;
    if (!c) return;
    const token = await ensureToken();
    const msg = c.available > 0
      ? `Hola ${firstName(a.client_name)}, gracias por venir a Esteticar. ¡Completaste tu tarjeta! Tu próxima Lavada Esencial es gratis.`
      : `Hola ${firstName(a.client_name)}, gracias por venir a Esteticar. Ya llevas ${c.progress} de ${c.goal} sellos en tu tarjeta: con ${c.goal}, tu siguiente Lavada Esencial es gratis.`;
    openWA(a.client_phone, `${msg}\n\nMira tu tarjeta aquí: ${SITE}/mi-carro/${token}`);
  };

  const cancel = async () => {
    const ok = await ui.confirm({ title: "¿Cancelar esta cita?", text: "Se libera el horario. Puedes restaurarla después desde la ficha.", confirm: "Cancelar cita", cancel: "No", danger: true });
    if (!ok) return;
    if (!(await patch({ status: "cancelada" }, "Cita cancelada"))) return;
    if (a.client_phone && await ui.confirm({ title: "¿Avisarle al cliente?", text: "Se abre WhatsApp con el mensaje listo.", confirm: "Sí, avisar", cancel: "No" })) {
      openWA(a.client_phone, `Hola ${firstName(a.client_name)}, te escribimos de Esteticar sobre tu cita del ${dayLabel(a.iso, today).toLowerCase()} a las ${fmtHour(a.hour ?? 8)}. `);
    }
    onClose();
  };

  // Restaurar: si otra cita ya tomó ese puesto, se pregunta antes de cruzarlas
  const restore = async () => {
    setBusy(true);
    const send = (force) => api("/api/appointments", { method: "PATCH", body: JSON.stringify({ id: a.id, updates: { status: "confirmada" }, force }) });
    try {
      try { await send(false); }
      catch (e) {
        if (!e.full) throw e;
        if (!(await ui.confirm({ title: "Esa hora ya se ocupó", text: "Otra cita tomó ese puesto. ¿Restaurarla igual? Luego puedes editarla y ponerle otra hora.", confirm: "Restaurar igual", cancel: "No" }))) { setBusy(false); return; }
        await send(true);
      }
      ui.toast("Cita restaurada"); onChanged();
    } catch (e) { ui.toast(`No se restauró: ${e.message}`, { tone: "error" }); }
    setBusy(false);
  };

  const remove = async () => {
    // Se borra de una vez en la base de datos (agenda, pagos, clientes y ventas quedan al día). Si solo quieres liberar la hora, usa Cancelar.
    const ok = await ui.confirm({ title: "¿Eliminar esta cita?", text: "Se borra para siempre, junto con su comprobante, y deja de contar en Ventas. Si solo quieres liberar la hora, mejor cancélala.", confirm: "Eliminar", cancel: "No", danger: true });
    if (!ok) return;
    hide(a.id, true);
    onClose();
    try {
      await api("/api/appointments", { method: "DELETE", body: JSON.stringify({ id: a.id }) });
      ui.toast(`Cita de ${firstName(a.client_name) || "cliente"} eliminada`);
    } catch (e) {
      if (!/ya no existe/i.test(e.message)) { hide(a.id, false); ui.toast("No se pudo eliminar: " + e.message, { tone: "error" }); }
    }
    onChanged();
  };

  const approve = async (ok) => { setBusy(true); try { if (await decidePayment(a, ok, ui)) onChanged(); } catch (e) { ui.toast(e.message, { tone: "error" }); } setBusy(false); };

  const Row = ({ icon, label, children }) => (
    <div className="flex gap-3 py-3">
      <Icon name={icon} size={18} className="mt-0.5 text-[#8a8278]" />
      <div className="min-w-0 flex-1"><p className="text-[12px] font-medium text-[#8a8278]">{label}</p><div className="text-[15px] text-[#141210]">{children}</div></div>
    </div>
  );

  return (
    <Sheet open onClose={onClose}
      title={
        <div className="flex items-center gap-3">
          <Avatar name={a.client_name} size={48} />
          <div className="min-w-0">
            <h2 className="truncate font-heading text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-[#141210]">{a.client_name || "Cliente"}</h2>
            <p className="text-[14px] text-[#6b645b]">{prettyPhone(a.client_phone)}{a.confirmation_code ? ` · ${a.confirmation_code}` : ""}</p>
          </div>
        </div>
      }
      footer={a.cancelled ? (
        <div className="flex gap-2">
          <Btn v="dark" className="flex-1" disabled={busy} onClick={restore}><Icon name="restore" size={17} />Restaurar cita</Btn>
          <Btn v="dangerSoft" onClick={remove}><Icon name="trash" size={17} />Eliminar</Btn>
        </div>
      ) : (
        <div className="flex gap-2">
          <Btn v="dark" className="flex-1" onClick={() => onEdit(a)}><Icon name="edit" size={17} />Editar o reprogramar</Btn>
          <Btn v="soft" s="icon" onClick={cancel} aria-label="Cancelar cita" title="Cancelar cita"><Icon name="x" size={18} /></Btn>
          <Btn v="dangerSoft" s="icon" onClick={remove} aria-label="Eliminar cita" title="Eliminar cita"><Icon name="trash" size={18} /></Btn>
        </div>
      )}>

      {/* Contacto */}
      {a.client_phone && (
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onChat({ phone: a.client_phone, name: a.client_name, appt: a })} className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#1FAF55]/10 text-[14px] font-semibold text-[#137a3a] hover:bg-[#1FAF55]/15"><Icon name="chat" size={17} />WhatsApp</button>
          <a href={telLink(a.client_phone)} className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#141210]/[0.06] text-[14px] font-semibold text-[#141210] hover:bg-[#141210]/[0.1]"><Icon name="phone" size={17} />Llamar</a>
        </div>
      )}

      {a.cancelled && <p className="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-[14px] font-medium text-red-700">Esta cita está cancelada.</p>}

      {/* Estado del carro */}
      {!a.cancelled && (
        <section className="mb-4 rounded-[22px] bg-white p-4 ring-1 ring-[#141210]/[0.07] sm:p-5">
          {(() => {
            const idx = STAGES.findIndex((x) => x.id === stage);
            const next = NEXT_STAGE[stage];
            const ICON = { agendado: "calendar", recibido: "car", en_proceso: "sparkle", listo: "flag", entregado: "key" };
            return (
              <>
                <div className="mb-5 flex items-center justify-between gap-3">
                  <p className="text-[13px] font-semibold text-[#4a443d]">Estado del vehículo</p>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${STAGE[stage].chip}`}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: STAGE[stage].dot }} />{STAGE[stage].label}
                  </span>
                </div>

                <ol className="relative grid grid-cols-5">
                  {/* Riel y avance */}
                  <span aria-hidden className="absolute left-[10%] right-[10%] top-[21px] h-[3px] rounded-full bg-[#141210]/[0.08]" />
                  <span aria-hidden className="absolute left-[10%] top-[21px] h-[3px] rounded-full bg-[#D4A017] transition-[width] duration-500 ease-out" style={{ width: `${(Math.max(0, idx) / (STAGES.length - 1)) * 80}%` }} />
                  {STAGES.map((s, i) => {
                    const done = i < idx, cur = i === idx;
                    return (
                      <li key={s.id} className="relative flex justify-center">
                        <button type="button" disabled={busy} onClick={() => s.id !== stage && setStage(s.id)} aria-current={cur ? "step" : undefined}
                          aria-label={`${s.label}${done ? ", hecho" : cur ? ", estado actual" : ""}`}
                          className="group flex w-full flex-col items-center gap-2 rounded-2xl px-0.5 pb-1 outline-none focus-visible:ring-2 focus-visible:ring-[#D4A017] disabled:cursor-wait">
                          <span className={`relative flex h-[45px] w-[45px] items-center justify-center rounded-full transition duration-300 ${
                            cur ? "scale-[1.06] bg-[#141210] text-[#D4A017] shadow-[0_8px_20px_-8px_rgba(20,18,16,.7)] ring-[5px] ring-[#D4A017]/20"
                            : done ? "bg-[#D4A017] text-white shadow-[0_4px_12px_-6px_rgba(212,160,23,.9)] group-hover:brightness-95"
                            : "bg-white text-[#b9b1a6] ring-2 ring-[#141210]/[0.09] group-hover:text-[#6b645b] group-hover:ring-[#141210]/25"}`}>
                            <Icon name={done ? "check" : ICON[s.id]} size={done ? 20 : 19} strokeWidth={done ? 2.5 : 1.9} />
                          </span>
                          <span className={`text-center text-[11.5px] leading-tight sm:text-[12px] ${cur ? "font-bold text-[#141210]" : done ? "font-medium text-[#6b645b]" : "font-medium text-[#a39b90]"}`}>{s.short}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>

                {next ? (
                  <Btn v={next === "entregado" ? "gold" : "dark"} className="mt-4 w-full" disabled={busy} onClick={() => setStage(next)}>
                    <Icon name={next === "entregado" ? "key" : "check"} size={18} />
                    {next === "recibido" ? "Marcar que llegó" : next === "en_proceso" ? "Empezar el trabajo" : next === "listo" ? "Marcar listo para entregar" : "Entregar al cliente"}
                  </Btn>
                ) : (
                  <p className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-[#141210]/[0.04] py-3 text-[14px] font-semibold text-[#4a443d]"><Icon name="check" size={17} className="text-[#1a8f47]" />Vehículo entregado</p>
                )}
                <p className="mt-2 text-center text-[12px] text-[#a39b90]">Si te equivocaste, toca cualquier paso para corregirlo.</p>
              </>
            );
          })()}
          {askValue && (
            <div className="mt-4 rounded-2xl bg-[#F7F5F0] p-3">
              <Field label="¿Cuánto pagó en total?" hint={redeemed ? "Ya está descontada la Lavada Esencial gratis de la tarjeta." : "Así sabemos qué canal trae las ventas."}>
                <input autoFocus inputMode="numeric" className={inputCls} value={value} onChange={(e) => setValue(e.target.value)} />
              </Field>
              <div className="mt-2 flex gap-2">
                <Btn v="gold" className="flex-1" disabled={busy} onClick={deliverWithValue}>Entregar y registrar</Btn>
                <Btn v="soft" onClick={() => setAskValue(false)}>Volver</Btn>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Tarjeta de fidelidad */}
      {!a.cancelled && a.loyalty && a.client_phone && (
        <section className="mb-4 rounded-[22px] bg-white p-4 ring-1 ring-[#141210]/[0.07] sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] font-semibold text-[#4a443d]">Tarjeta de fidelidad</p>
            <span className="font-heading text-[15px] font-extrabold tabular-nums text-[#141210]">{a.loyalty.available > 0 ? a.loyalty.goal : a.loyalty.progress}<span className="text-[#a39b90]">/{a.loyalty.goal}</span></span>
          </div>
          <div className="mt-3 grid grid-cols-10 gap-1.5" aria-hidden>
            {Array.from({ length: a.loyalty.goal }, (_, i) => (
              <span key={i} className={`h-2.5 rounded-full ${i < (a.loyalty.available > 0 ? a.loyalty.goal : a.loyalty.progress) ? "bg-[#D4A017]" : "bg-[#141210]/[0.08]"}`} />
            ))}
          </div>
          {redeemed ? (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[#e9f6ee] px-3.5 py-3">
              <p className="text-[14px] font-semibold text-[#137a3a]"><Icon name="check" size={16} className="mr-1 inline" />Lavada Esencial gratis aplicada (−{money(LOYALTY.rewardValue)})</p>
              <button disabled={busy} onClick={() => redeem(true)} className="shrink-0 text-[13px] font-semibold text-[#6b645b] underline">Quitar</button>
            </div>
          ) : a.loyalty.available > 0 ? (
            <div className="mt-3 rounded-2xl bg-[#FBF3DC] p-3.5">
              <p className="text-[14px] font-semibold text-[#6b4d00]">{firstName(a.client_name) || "Este cliente"} tiene {a.loyalty.available > 1 ? `${a.loyalty.available} Lavadas Esenciales gratis` : "una Lavada Esencial gratis"}</p>
              <Btn v="gold" className="mt-2.5 w-full" disabled={busy} onClick={() => redeem(false)}>Aplicar en esta cita</Btn>
            </div>
          ) : (
            <p className="mt-3 text-[13px] text-[#6b645b]">{a.loyalty.goal - a.loyalty.progress === 1 ? "Le falta 1 servicio" : `Le faltan ${a.loyalty.goal - a.loyalty.progress} servicios`} para la Lavada Esencial gratis.</p>
          )}
          {isWebBooking(a) ? (
            <p className="mt-2 text-[12.5px] text-[#8a8278]">{stage === "entregado" || redeemed ? "Reservada por la página." : "Reservada por la página: suma un sello al marcarla como entregada."}</p>
          ) : (
            <div className="mt-3 rounded-2xl bg-[#F7F5F0] p-3">
              <p className="text-[13px] text-[#4a443d]">Esta cita <strong>no suma sello</strong> porque no se reservó por la página.</p>
              <Btn v="soft" s="sm" className="mt-2" onClick={() => openWA(a.client_phone, inviteWeb(a.client_name, a.loyalty))}><Icon name="chat" size={15} />Invitarlo a reservar por la página</Btn>
            </div>
          )}
          {stage === "entregado" && isWebBooking(a) && (
            <Btn v="soft" className="mt-3 w-full" onClick={sendCard}><Icon name="chat" size={17} />Enviarle su tarjeta por WhatsApp</Btn>
          )}
        </section>
      )}

      {/* Pago web */}
      {pay && (
        <section className={`mb-4 rounded-[20px] p-4 ring-1 ${a.payment_status === "por_revisar" ? "bg-[#fffaeb] ring-[#D4A017]/40" : "bg-white ring-[#141210]/[0.07]"}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-semibold text-[#4a443d]">Pago de la reserva</p>
            <Chip className={pay.chip}>{pay.label}</Chip>
          </div>
          <div className="mt-3 flex gap-3">
            {a.receipt_url && (/\.pdf$/i.test(a.receipt_path || "")
              ? <a href={a.receipt_url} target="_blank" rel="noreferrer" className="flex h-24 w-20 shrink-0 items-center justify-center rounded-xl bg-[#141210]/[0.05] text-[12px] font-semibold underline">PDF</a>
              : <a href={a.receipt_url} target="_blank" rel="noreferrer" className="h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-[#141210]/[0.05]"><img src={a.receipt_url} alt="Comprobante" className="h-full w-full object-cover" /></a>)}
            <dl className="grid flex-1 grid-cols-2 gap-x-3 gap-y-1 text-[14px]">
              <dt className="text-[#8a8278]">Servicio</dt><dd className="text-right tabular-nums">{money(a.service_value)}</dd>
              <dt className="text-[#8a8278]">Anticipo (10 %)</dt><dd className="text-right tabular-nums">{money(a.deposit_amount)}</dd>
              {a.payment_status === "aprobado"
                ? <><dt className="text-[#8a8278]">Pagó</dt><dd className="text-right font-semibold tabular-nums text-emerald-700">{money(paidOf(a))}</dd></>
                : a.attribution?.receipt?.monto ? <><dt className="text-[#8a8278]">El comprobante dice</dt><dd className="text-right font-semibold tabular-nums">{money(a.attribution.receipt.monto)}</dd></> : null}
              {restOf(a) !== null && a.payment_status === "aprobado" ? <><dt className="text-[#8a8278]">Falta cobrar</dt><dd className="text-right font-semibold tabular-nums">{restOf(a) > 0 ? money(restOf(a)) : "Nada, pagó todo"}</dd></> : null}
            </dl>
          </div>
          {a.payment_status === "por_revisar" && (
            <div className="mt-3 flex gap-2">
              <Btn v="green" className="flex-1" disabled={busy} onClick={() => approve(true)}><Icon name="check" size={17} />Sí llegó · Confirmar</Btn>
              <Btn v="soft" disabled={busy} onClick={() => approve(false)}>No llegó</Btn>
            </div>
          )}
          {a.payment_status === "pendiente" && a.client_phone && (
            <Btn v="soft" className="mt-3 w-full" onClick={() => openWA(a.client_phone, `Hola ${firstName(a.client_name)}, vimos tu reserva ${a.confirmation_code || ""} en Esteticar para el ${dayLabel(a.iso, today).toLowerCase()} a las ${fmtHour(a.hour ?? 8)}. Para confirmarla nos falta el comprobante del anticipo de ${money(a.deposit_amount)}. ¿Nos lo envías por aquí?`)}>
              <Icon name="chat" size={17} />Pedir comprobante
            </Btn>
          )}
        </section>
      )}

      {/* Datos */}
      <section className="divide-y divide-[#141210]/[0.06] rounded-[20px] bg-white px-4 ring-1 ring-[#141210]/[0.07]">
        <Row icon="car" label="Servicio">
          <p className="font-semibold">{a.service || "—"}</p>
          <p className="text-[13px] text-[#6b645b]">{[a.vehicle_type, a.placa].filter(Boolean).join(" · ") || "Sin placa"}{priceOf(a) ? ` · ${money(priceOf(a))}` : ""}</p>
        </Row>
        <Row icon="calendar" label="Cuándo">
          <p className="font-semibold">{cap(longDate(a.iso))}, {fmtHour(a.hour ?? 8)}</p>
          {a.delivery && <p className="text-[13px] text-[#6b645b]">Entrega {a.delivery.date === a.iso ? "el mismo día" : dayLabel(a.delivery.date, today).toLowerCase()} a las {fmtHour(hourOf(a.delivery.time) ?? 17)}{a.bay ? ` · ${a.bay}` : ""}</p>}
        </Row>
        <Row icon="pin" label="Traslado">
          <p>{isPickup(a) ? "Recogemos y entregamos" : "El cliente trae el vehículo"}</p>
          {a.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.address + ", Manizales")}`} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-[#8a650a] underline">{a.address}</a>}
        </Row>
        <Row icon="link" label="Seguimiento del cliente">
          <div className="mt-1 flex flex-wrap gap-2">
            <Btn v="soft" s="sm" onClick={() => trackingLink(true)}><Icon name="chat" size={15} />Enviar enlace</Btn>
            <Btn v="soft" s="sm" onClick={() => trackingLink(false)}><Icon name="copy" size={15} />Copiar</Btn>
          </div>
        </Row>
        <Row icon="chart" label="De dónde llegó">{CHANNEL(a)}</Row>
      </section>

      {/* Notas */}
      <Field label="Notas internas" hint="Solo las ve el equipo. Se guardan al salir del campo." className="mt-4">
        <textarea rows={3} className={`${inputCls} h-auto py-3`} value={notes} placeholder="Ej: rayón en la puerta trasera, cliente pide aroma neutro"
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => notes !== (a.notes || "") && patch({ notes }, "Nota guardada")} />
      </Field>

      {/* Historial */}
      {history.length > 0 && (
        <section className="mt-5">
          <p className="mb-2 text-[13px] font-semibold text-[#4a443d]">Otras visitas de {firstName(a.client_name)} · {history.length}</p>
          <ul className="space-y-1.5">
            {history.slice(0, 8).map((h) => (
              <li key={h.id}>
                <button onClick={() => onOpen(h)} className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white px-3.5 py-2.5 text-left ring-1 ring-[#141210]/[0.06] hover:ring-[#141210]/20">
                  <span className="min-w-0"><span className="block truncate text-[14px] font-medium">{h.service}</span><span className="text-[12px] text-[#8a8278]">{h.iso ? cap(fmtDate(h.iso)) : ""}{h.cancelled ? " · cancelada" : ""}</span></span>
                  {priceOf(h) > 0 && <span className="shrink-0 text-[13px] tabular-nums text-[#6b645b]">{money(priceOf(h))}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Sheet>
  );
}

// ─── Crear o editar cita ────────────────────────────────────────────────────
const VEHICLES = [["Carro", "Carro"], ["Camioneta", "Camioneta"], ["Camioneta 7 puestos", "7 puestos"], ["Moto", "Moto"]];
const bayList = (n) => Array.from({ length: n }, (_, i) => `Puesto ${i + 1}`);

export function CitaEditor({ appt, data, cfg, today, onClose, onSaved }) {
  const ui = useUI();
  const isNew = !appt?.id;
  const pad = (n) => String(n).padStart(2, "0");
  const [f, setF] = useState(() => ({
    client_name: appt?.client_name || "", client_phone: appt?.client_phone || "",
    service: appt?.service || "", vehicle_type: appt?.vehicle_type || "Carro", placa: appt?.placa || "",
    date: appt?.iso || appt?.date || today, hour: appt?.hour ?? 8, bay: appt?.bay || "",
    pickup: appt ? isPickup(appt) : false, address: appt?.address || "",
    value: String(appt ? (Number(appt.service_value) || parseInt(String(appt.price_display || "").replace(/\D/g, ""), 10) || "") : ""),
    notes: appt?.notes || "",
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState({});
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));

  // Clientes conocidos para autocompletar
  const known = useMemo(() => {
    const m = new Map();
    for (const a of data.appts) { const k = last10(a.client_phone); if (k.length === 10 && a.client_name) m.set(k, { name: a.client_name, phone: a.client_phone, placa: a.placa, vehicle: a.vehicle_type }); }
    return [...m.values()];
  }, [data.appts]);
  const suggestions = f.client_name.length >= 2 && isNew ? known.filter((c) => norm(c.name).includes(norm(f.client_name)) || last10(c.phone).includes(f.client_name.replace(/\D/g, "") || "~")).slice(0, 4) : [];

  const dayCounts = useMemo(() => { const c = {}; for (const a of data.appts) if (a.iso && !a.cancelled && a.id !== appt?.id) c[a.iso] = (c[a.iso] || 0) + 1; return c; }, [data.appts, appt?.id]);
  const closed = f.date ? closedReason(cfg, f.date) : null;
  const open = closed ? null : cfg.open[weekday(f.date)];
  const hours = open ? Array.from({ length: open[1] - open[0] }, (_, i) => open[0] + i) : [];
  const hrs = serviceHours(f.service, SERVICES);
  // Mismo cálculo que la página: cuenta todas las horas del trabajo (aunque siga al otro día), bloqueos y festivos
  const freeAt = useMemo(() => (open ? freeByHour(cfg, data.appts, data.blocks, f.date, hrs, appt?.id) : {}), [cfg, data.appts, data.blocks, f.date, hrs, appt?.id, open]);
  const full = !!open && (freeAt[f.hour] ?? 0) < 1;
  const delivery = estimateDelivery(cfg, f.date, `${pad(f.hour)}:00`, hrs);

  const pickService = (name) => {
    const s = SERVICES.find((x) => norm(x.name) === norm(name));
    setF((x) => ({ ...x, service: name, value: s && !x.value ? String(priceOn(s, sizeOf(x.vehicle_type))) : x.value }));
  };

  const save = async () => {
    const e = {};
    if (f.client_name.trim().length < 2) e.client_name = "Escribe el nombre";
    if (f.client_phone && last10(f.client_phone).length < 10) e.client_phone = "Revisa el celular (10 dígitos)";
    if (!f.service.trim()) e.service = "Elige o escribe el servicio";
    if (!f.date) e.date = "Elige la fecha";
    setErr(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const time = `${pad(f.hour)}:00`;
    const value = parseInt(String(f.value).replace(/\D/g, ""), 10) || null;
    const row = {
      client_name: f.client_name.trim(), client_phone: f.client_phone.trim(), service: f.service.trim(),
      vehicle_type: f.vehicle_type, placa: f.placa.trim().toUpperCase() || null,
      date: spanishDate(f.date, time), time, bay: f.bay || null,
      traslado: f.pickup ? "Recogida y entrega a domicilio" : "Traigo y recojo mi vehículo",
      address: f.pickup ? f.address.trim() || null : null,
      duration_hours: hrs, notes: f.notes.trim() || null,
      price_display: value ? money(value) : null, service_value: value,
    };
    // El servidor revisa los cupos con la agenda al día (otra persona pudo reservar hace un momento).
    // Si se cruza, se pregunta antes de agendar igual.
    const send = async (body) => {
      try { return await api("/api/appointments", body(false)); }
      catch (e) {
        if (!e.full) throw e;
        const ok = await ui.confirm({ title: "Ese horario ya está lleno", text: `A las ${fmtHour(f.hour)} no hay puesto libre para las ${hrs} h que toma este servicio: se cruzaría con otra cita. ¿Agendar igual?`, confirm: "Agendar igual", cancel: "Elegir otra hora" });
        if (!ok) { const c = new Error(""); c.cancelled = true; throw c; }
        return api("/api/appointments", body(true));
      }
    };
    try {
      if (isNew) {
        await send((force) => ({ method: "POST", body: JSON.stringify({ ...row, status: "confirmada", channel: "manual", origin: "Agenda", created_date: new Date().toISOString(), force }) }));
        ui.toast(`Cita agendada · ${dayLabel(f.date, today)}, ${fmtHour(f.hour)}`);
      } else {
        const moved = appt.iso !== f.date || appt.hour !== f.hour;
        await send((force) => ({ method: "PATCH", body: JSON.stringify({ id: appt.id, updates: row, force }) }));
        ui.toast(moved ? `Cita movida a ${dayLabel(f.date, today).toLowerCase()}, ${fmtHour(f.hour)}` : "Cambios guardados");
        if (moved && f.client_phone && await ui.confirm({ title: "¿Avisarle del cambio?", text: "Se abre WhatsApp con la nueva fecha.", confirm: "Sí, avisar", cancel: "No" })) {
          openWA(f.client_phone, `Hola ${firstName(f.client_name)}, tu cita en Esteticar quedó para el ${longDate(f.date)} a las ${fmtHour(f.hour)}.`);
        }
      }
      onSaved();
    } catch (e2) { if (!e2.cancelled) ui.toast(e2.message, { tone: "error" }); setBusy(false); }
  };

  return (
    <Sheet open onClose={onClose} wide title={isNew ? "Nueva cita" : "Editar cita"} subtitle={isNew ? "Para clientes que llaman o llegan al taller." : appt.client_name}
      footer={<Btn v="dark" s="lg" className="w-full" disabled={busy} onClick={save}>{busy ? "Guardando…" : isNew ? "Agendar cita" : "Guardar cambios"}</Btn>}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="relative">
            <Field label="Cliente" error={err.client_name}>
              <input className={inputCls} autoComplete="off" value={f.client_name} onChange={set("client_name")} placeholder="Nombre o celular" />
            </Field>
            {suggestions.length > 0 && (
              <ul className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-[#141210]/10">
                {suggestions.map((c) => (
                  <li key={c.phone}><button type="button" onClick={() => setF((x) => ({ ...x, client_name: c.name, client_phone: c.phone, placa: x.placa || c.placa || "", vehicle_type: c.vehicle || x.vehicle_type }))}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-[#F7F5F0]"><Avatar name={c.name} size={30} /><span className="min-w-0"><span className="block truncate text-[14px] font-semibold">{c.name}</span><span className="text-[12px] text-[#8a8278]">{prettyPhone(c.phone)}{c.placa ? ` · ${c.placa}` : ""}</span></span></button></li>
                ))}
              </ul>
            )}
          </div>
          <Field label="Celular" error={err.client_phone}><input className={inputCls} type="tel" inputMode="tel" value={f.client_phone} onChange={set("client_phone")} placeholder="300 000 0000" /></Field>
        </div>

        <Field label="Servicio" error={err.service} hint={f.service.trim() ? `Toma unas ${hrs} h de trabajo` : undefined}>
          <input className={inputCls} list="panel-servicios" value={f.service} onChange={(e) => pickService(e.target.value)} placeholder="Busca o escribe el servicio" />
          <datalist id="panel-servicios">{OFFER.map((s) => <option key={s.id} value={s.name}>{s.priceDisplay}</option>)}</datalist>
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Vehículo"><Segmented value={f.vehicle_type} onChange={set("vehicle_type")} options={VEHICLES} className="!flex w-full [&>button]:flex-1 [&>button]:!px-1.5" /></Field>
          <Field label="Placa"><input className={`${inputCls} uppercase`} value={f.placa} onChange={set("placa")} placeholder="ABC123" maxLength={8} /></Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Día" error={err.date}><DateField value={f.date} onChange={(d) => setF((x) => ({ ...x, date: d }))} today={today} cfg={cfg} counts={dayCounts} blocks={data.blocks} invalid={!!err.date} /></Field>
          <Field label="Puesto">
            <select className={inputCls} value={f.bay} onChange={set("bay")}>
              <option value="">Sin asignar</option>
              {bayList(cfg.bays).map((b) => <option key={b}>{b}</option>)}
            </select>
          </Field>
        </div>

        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-[#4a443d]">Hora de llegada</p>
          {hours.length ? (
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5">
              {hours.map((h) => {
                const free = Math.max(0, freeAt[h] ?? 0);
                const blocked = isBlocked(data.blocks || [], f.date, h);
                const on = f.hour === h;
                return (
                  <button key={h} type="button" onClick={() => setF((x) => ({ ...x, hour: h }))}
                    className={`rounded-xl px-2 py-2 text-center transition ${on ? "bg-[#141210] text-white" : "bg-white ring-1 ring-[#141210]/10 hover:ring-[#141210]/30"}`}>
                    <span className="block text-[14px] font-semibold">{fmtHour(h).replace(":00", "")}</span>
                    <span className={`block text-[11px] ${on ? "text-white/80" : free < 1 ? "font-semibold text-red-600" : "text-[#8a8278]"}`}>{blocked ? "bloqueado" : free < 1 ? "lleno" : `${free} libre${free === 1 ? "" : "s"}`}</span>
                  </button>
                );
              })}
            </div>
          ) : <p className="rounded-xl bg-red-50 px-3 py-2.5 text-[14px] text-red-700">{closed === "Domingo" ? "Los domingos no se trabaja." : closed?.startsWith("Festivo") ? `Ese día es festivo (${closed.replace("Festivo · ", "")}). No se trabaja.` : "Ese día el taller está cerrado."}</p>}
          {full && <p className="mt-2 flex items-center gap-2 text-[13px] font-medium text-amber-700"><Icon name="alert" size={16} />No hay puesto libre para las {hrs} h que toma este servicio desde esa hora. Puedes agendar igual.</p>}
          {delivery && <p className="mt-2 text-[13px] text-[#6b645b]">Entrega estimada: {dayLabel(delivery.date, today).toLowerCase()}, {fmtHour(hourOf(delivery.time) ?? 17)}</p>}
        </div>

        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-[#4a443d]">Traslado</p>
          <Segmented value={f.pickup ? "si" : "no"} onChange={(v) => setF((x) => ({ ...x, pickup: v === "si" }))} options={[["no", "Lo trae el cliente"], ["si", "Lo recogemos"]]} className="!flex w-full [&>button]:flex-1" />
          {f.pickup && <input className={`${inputCls} mt-2`} value={f.address} onChange={set("address")} placeholder="Dirección en Manizales" />}
        </div>

        <Field label="Valor del servicio" hint="Opcional. Se usa para medir las ventas.">
          <input className={inputCls} inputMode="numeric" value={f.value ? Number(String(f.value).replace(/\D/g, "")).toLocaleString("es-CO") : ""} onChange={(e) => setF((x) => ({ ...x, value: e.target.value.replace(/\D/g, "") }))} placeholder="$ 0" />
        </Field>
        <Field label="Notas"><textarea rows={2} className={`${inputCls} h-auto py-3`} value={f.notes} onChange={set("notes")} /></Field>
      </div>
    </Sheet>
  );
}
